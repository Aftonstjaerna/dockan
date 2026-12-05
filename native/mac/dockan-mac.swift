// Inbyggd macOS-hjälpare för Dockan (Apple Silicon / ARM64)
// Kompileras med: swiftc -O native/mac/dockan-mac.swift -o src/bin/dockan-mac

import Cocoa
import ApplicationServices
import CoreGraphics
import Foundation

// Dynamisk länkning av odokumenterade men stabila systemfunktioner så att kompilering aldrig fallerar
private let rtldDefault = UnsafeMutableRawPointer(bitPattern: -2)

private typealias AXGetWindowFn = @convention(c) (AXUIElement, UnsafeMutablePointer<CGWindowID>) -> AXError
private let axGetWindow: AXGetWindowFn? = {
  guard let sym = dlsym(rtldDefault, "_AXUIElementGetWindow") else { return nil }
  return unsafeBitCast(sym, to: AXGetWindowFn.self)
}()

private typealias CoreDockGetAutoHideFn = @convention(c) () -> DarwinBoolean
private typealias CoreDockSetAutoHideFn = @convention(c) (DarwinBoolean) -> Void
private let coreDockGetAutoHide: CoreDockGetAutoHideFn? = {
  guard let sym = dlsym(rtldDefault, "CoreDockGetAutoHideEnabled") else { return nil }
  return unsafeBitCast(sym, to: CoreDockGetAutoHideFn.self)
}()
private let coreDockSetAutoHide: CoreDockSetAutoHideFn? = {
  guard let sym = dlsym(rtldDefault, "CoreDockSetAutoHideEnabled") else { return nil }
  return unsafeBitCast(sym, to: CoreDockSetAutoHideFn.self)
}()

private func jsonOut(_ value: Any) {
  if let data = try? JSONSerialization.data(withJSONObject: value, options: []),
     let str = String(data: data, encoding: .utf8) {
    print(str)
  } else {
    print("null")
  }
}

private func axAttribute(_ el: AXUIElement, _ attr: String) -> AnyObject? {
  var ref: AnyObject?
  let err = AXUIElementCopyAttributeValue(el, attr as CFString, &ref)
  return err == .success ? ref : nil
}

private func axWindows(for pid: pid_t) -> [AXUIElement] {
  let app = AXUIElementCreateApplication(pid)
  guard let arr = axAttribute(app, kAXWindowsAttribute) as? [AXUIElement] else { return [] }
  return arr
}

private func axWindowId(_ win: AXUIElement) -> Int {
  guard let fn = axGetWindow else { return 0 }
  var wid: CGWindowID = 0
  return fn(win, &wid) == .success ? Int(wid) : 0
}

private func findAXWindow(pid: pid_t, hwnd: Int) -> AXUIElement? {
  let wins = axWindows(for: pid)
  if hwnd > 0 {
    for w in wins where axWindowId(w) == hwnd { return w }
  }
  return wins.first
}

private func appInfo(for pid: pid_t) -> (exe: String, bundleId: String, name: String) {
  guard let app = NSRunningApplication(processIdentifier: pid) else { return ("", "", "") }
  return (
    app.executableURL?.path ?? "",
    app.bundleIdentifier ?? "",
    app.localizedName ?? ""
  )
}

// MARK: - Fönsterhantering

private func cmdWindows() {
  let opts: CGWindowListOption = [.excludeDesktopElements]
  guard let list = CGWindowListCopyWindowInfo(opts, kCGNullWindowID) as? [[String: Any]] else {
    jsonOut([])
    return
  }

  let selfPid = ProcessInfo.processInfo.processIdentifier
  var axCache: [pid_t: [AXUIElement]] = [:]
  var out: [[String: Any]] = []

  for w in list {
    let layer = (w[kCGWindowLayer as String] as? Int) ?? -1
    if layer != 0 { continue }

    let pid = pid_t((w[kCGWindowOwnerPID as String] as? Int) ?? 0)
    if pid <= 0 || pid == selfPid { continue }

    let wid = (w[kCGWindowNumber as String] as? Int) ?? 0
    if wid <= 0 { continue }

    let boundsDict = w[kCGWindowBounds as String] as? [String: Any] ?? [:]
    let bx = (boundsDict["X"] as? Double) ?? 0
    let by = (boundsDict["Y"] as? Double) ?? 0
    let bw = (boundsDict["Width"] as? Double) ?? 0
    let bh = (boundsDict["Height"] as? Double) ?? 0
    let onScreen = (w[kCGWindowIsOnscreen as String] as? Bool) ?? false

    let info = appInfo(for: pid)
    if info.bundleId == "com.apple.dock" || info.bundleId == "com.apple.WindowManager" { continue }

    var title = (w[kCGWindowName as String] as? String) ?? ""
    var minimized = false

    // Hämta titel och minimeringsstatus via Accessibility när det behövs
    if axCache[pid] == nil { axCache[pid] = axWindows(for: pid) }
    if let axWin = axCache[pid]?.first(where: { axWindowId($0) == wid }) {
      if title.isEmpty, let axTitle = axAttribute(axWin, kAXTitleAttribute) as? String {
        title = axTitle
      }
      if let minVal = axAttribute(axWin, kAXMinimizedAttribute) as? Bool {
        minimized = minVal
      }
    }

    if !onScreen && !minimized { continue }
    if !minimized && (bw < 2 || bh < 2) { continue }

    let ownerName = (w[kCGWindowOwnerName as String] as? String) ?? info.name
    if title.isEmpty {
      // Utan skärminspelningsbehörighet kan CGWindowName vara tom; använd programnamnet så appen ändå syns
      title = ownerName
    }
    if title.isEmpty { continue }

    out.append([
      "hwnd": wid,
      "pid": Int(pid),
      "title": title,
      "exe": info.exe,
      "bundleId": info.bundleId,
      "appName": ownerName,
      "cls": info.bundleId.isEmpty ? ownerName : info.bundleId,
      "minimized": minimized,
      "bounds": ["x": Int(bx), "y": Int(by), "width": Int(bw), "height": Int(bh)],
    ])
  }

  jsonOut(out)
}

private func cmdForeground() {
  guard let front = NSWorkspace.shared.frontmostApplication else {
    jsonOut(["hwnd": 0, "pid": 0, "title": "Skrivbordet", "fullscreen": false, "bundleId": ""])
    return
  }

  let pid = front.processIdentifier
  let bundleId = front.bundleIdentifier ?? ""
  let appName = front.localizedName ?? ""
  let appEl = AXUIElementCreateApplication(pid)

  var hwnd = 0
  var title = ""
  var fullscreen = false

  if let focusedWin = axAttribute(appEl, kAXFocusedWindowAttribute) {
    let axWin = focusedWin as! AXUIElement
    hwnd = axWindowId(axWin)
    title = (axAttribute(axWin, kAXTitleAttribute) as? String) ?? ""
    if let fs = axAttribute(axWin, "AXFullScreen") as? Bool, fs {
      fullscreen = true
    }
  }

  // Fallback via CGWindowList om Accessibility-behörighet saknas
  if hwnd == 0 {
    if let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] {
      for w in list {
        let wPid = pid_t((w[kCGWindowOwnerPID as String] as? Int) ?? 0)
        let layer = (w[kCGWindowLayer as String] as? Int) ?? -1
        if wPid == pid && layer == 0 {
          hwnd = (w[kCGWindowNumber as String] as? Int) ?? 0
          if title.isEmpty { title = (w[kCGWindowName as String] as? String) ?? "" }
          if !fullscreen, let b = w[kCGWindowBounds as String] as? [String: Any] {
            let bw = (b["Width"] as? Double) ?? 0
            let bh = (b["Height"] as? Double) ?? 0
            let screen = CGDisplayBounds(CGMainDisplayID())
            if bw >= screen.width && bh >= screen.height { fullscreen = true }
          }
          break
        }
      }
    }
  }

  let isDesktop = bundleId == "com.apple.finder" && hwnd == 0
  if isDesktop { title = "Skrivbordet" }
  else if title.isEmpty { title = appName }

  jsonOut([
    "hwnd": hwnd,
    "pid": Int(pid),
    "title": title,
    "fullscreen": fullscreen,
    "bundleId": bundleId,
  ])
}

private func cmdActivate(_ hwnd: Int, _ pid: pid_t) {
  if let app = NSRunningApplication(processIdentifier: pid) {
    if #available(macOS 14.0, *) {
      app.activate()
    } else {
      app.activate(options: .activateIgnoringOtherApps)
    }
  }
  if let win = findAXWindow(pid: pid, hwnd: hwnd) {
    if (axAttribute(win, kAXMinimizedAttribute) as? Bool) == true {
      AXUIElementSetAttributeValue(win, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
    }
    AXUIElementPerformAction(win, kAXRaiseAction as CFString)
  }
}

private func cmdMinimize(_ hwnd: Int, _ pid: pid_t) {
  guard let win = findAXWindow(pid: pid, hwnd: hwnd) else { return }
  let isMin = (axAttribute(win, kAXMinimizedAttribute) as? Bool) == true
  if isMin {
    cmdActivate(hwnd, pid)
  } else {
    AXUIElementSetAttributeValue(win, kAXMinimizedAttribute as CFString, kCFBooleanTrue)
  }
}

private func cmdClose(_ hwnd: Int, _ pid: pid_t) {
  guard let win = findAXWindow(pid: pid, hwnd: hwnd),
        let closeBtn = axAttribute(win, kAXCloseButtonAttribute) else { return }
  AXUIElementPerformAction(closeBtn as! AXUIElement, kAXPressAction as CFString)
}

// MARK: - Programskanning

private func scanAppDir(_ dir: String, depth: Int, into out: inout [[String: Any]], seen: inout Set<String>) {
  let fm = FileManager.default
  guard let entries = try? fm.contentsOfDirectory(atPath: dir) else { return }
  for name in entries {
    let full = (dir as NSString).appendingPathComponent(name)
    if name.hasSuffix(".app") {
      if seen.contains(full) { continue }
      seen.insert(full)
      let bundle = Bundle(path: full)
      let info = bundle?.infoDictionary ?? [:]
      let displayName = (info["CFBundleDisplayName"] as? String)
        ?? (info["CFBundleName"] as? String)
        ?? (name as NSString).deletingPathExtension
      let exe = bundle?.executablePath ?? ""
      let bundleId = bundle?.bundleIdentifier ?? ""
      out.append([
        "name": displayName,
        "path": full,
        "exe": exe,
        "bundleId": bundleId,
      ])
    } else if depth < 2 {
      var isDir: ObjCBool = false
      if fm.fileExists(atPath: full, isDirectory: &isDir), isDir.boolValue, !name.hasPrefix(".") {
        scanAppDir(full, depth: depth + 1, into: &out, seen: &seen)
      }
    }
  }
}

private func cmdApps() {
  var out: [[String: Any]] = []
  var seen = Set<String>()
  let home = NSHomeDirectory()
  let dirs = [
    "/Applications",
    "/System/Applications",
    (home as NSString).appendingPathComponent("Applications"),
  ]
  for d in dirs { scanAppDir(d, depth: 0, into: &out, seen: &seen) }
  jsonOut(out)
}

// MARK: - Papperskorg

private func cmdTrash() {
  let fm = FileManager.default
  let trashPath = (NSHomeDirectory() as NSString).appendingPathComponent(".Trash")
  guard let entries = try? fm.contentsOfDirectory(atPath: trashPath) else {
    jsonOut(["items": 0, "size": 0])
    return
  }
  var count = 0
  var total: Int64 = 0
  let keys: Set<URLResourceKey> = [.totalFileAllocatedSizeKey, .fileSizeKey, .isDirectoryKey]
  for name in entries where !name.hasPrefix(".") {
    count += 1
    let url = URL(fileURLWithPath: (trashPath as NSString).appendingPathComponent(name))
    if let vals = try? url.resourceValues(forKeys: keys) {
      if vals.isDirectory == true {
        if let sub = fm.enumerator(at: url, includingPropertiesForKeys: Array(keys)) {
          for case let fileUrl as URL in sub {
            if let sv = try? fileUrl.resourceValues(forKeys: keys), sv.isDirectory != true {
              total += Int64(sv.totalFileAllocatedSize ?? sv.fileSize ?? 0)
            }
          }
        }
      } else {
        total += Int64(vals.totalFileAllocatedSize ?? vals.fileSize ?? 0)
      }
    }
  }
  jsonOut(["items": count, "size": total])
}

private func cmdEmptyTrash() {
  let script = NSAppleScript(source: "tell application \"Finder\" to empty trash")
  var err: NSDictionary?
  script?.executeAndReturnError(&err)
  if err != nil {
    let fm = FileManager.default
    let trashPath = (NSHomeDirectory() as NSString).appendingPathComponent(".Trash")
    if let entries = try? fm.contentsOfDirectory(atPath: trashPath) {
      for name in entries where name != ".DS_Store" {
        try? fm.removeItem(atPath: (trashPath as NSString).appendingPathComponent(name))
      }
    }
  }
}

// MARK: - Docka, lås, tangenter & media

private func cmdDockHide(_ hide: Bool) {
  if let getFn = coreDockGetAutoHide, let setFn = coreDockSetAutoHide {
    if getFn().boolValue != hide {
      setFn(DarwinBoolean(hide))
    }
    return
  }
  let task = Process()
  task.executableURL = URL(fileURLWithPath: "/usr/bin/defaults")
  task.arguments = ["write", "com.apple.dock", "autohide", "-bool", hide ? "true" : "false"]
  try? task.run()
  task.waitUntilExit()
}

private func cmdLock() {
  if let handle = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_LAZY),
     let sym = dlsym(handle, "SACLockScreenImmediate") {
    typealias LockFn = @convention(c) () -> Void
    let fn = unsafeBitCast(sym, to: LockFn.self)
    fn()
    return
  }
  let task = Process()
  task.executableURL = URL(fileURLWithPath: "/usr/bin/pmset")
  task.arguments = ["displaysleepnow"]
  try? task.run()
}

private func postMediaKey(_ key: Int32) {
  for down in [true, false] {
    let flags = NSEvent.ModifierFlags(rawValue: down ? 0xa00 : 0xb00)
    let data1 = Int((key << 16) | (down ? 0xa00 : 0xb00))
    if let ev = NSEvent.otherEvent(
      with: .systemDefined,
      location: .zero,
      modifierFlags: flags,
      timestamp: 0,
      windowNumber: 0,
      context: nil,
      subtype: 8,
      data1: data1,
      data2: -1
    ) {
      ev.cgEvent?.post(tap: .cghidEventTap)
    }
  }
}

private func cmdMediaKey(_ name: String) {
  let map: [String: Int32] = [
    "volup": 0,     // NX_KEYTYPE_SOUND_UP
    "voldown": 1,   // NX_KEYTYPE_SOUND_DOWN
    "mute": 7,      // NX_KEYTYPE_MUTE
    "play": 16,     // NX_KEYTYPE_PLAY
    "next": 17,     // NX_KEYTYPE_NEXT
    "prev": 18,     // NX_KEYTYPE_PREVIOUS
  ]
  if let code = map[name] { postMediaKey(code) }
}

private func cmdCombo(_ args: [String]) {
  // Format: valfria modifierare (cmd, shift, ctrl, opt) följt av virtuell nyckelkod (CGKeyCode)
  var flags: CGEventFlags = []
  var keyCodes: [CGKeyCode] = []
  for a in args {
    switch a.lowercased() {
    case "cmd": flags.insert(.maskCommand)
    case "shift": flags.insert(.maskShift)
    case "ctrl": flags.insert(.maskControl)
    case "opt", "alt": flags.insert(.maskAlternate)
    default:
      if let code = UInt16(a) { keyCodes.append(code) }
    }
  }
  guard let src = CGEventSource(stateID: .hidSystemState) else { return }
  for k in keyCodes {
    if let down = CGEvent(keyboardEventSource: src, virtualKey: k, keyDown: true) {
      down.flags = flags
      down.post(tap: .cghidEventTap)
    }
    if let up = CGEvent(keyboardEventSource: src, virtualKey: k, keyDown: false) {
      up.flags = flags
      up.post(tap: .cghidEventTap)
    }
  }
}

// MARK: - Startpunkt

let args = Array(CommandLine.arguments.dropFirst())
let cmd = args.first ?? ""

switch cmd {
case "windows":
  cmdWindows()
case "foreground":
  cmdForeground()
case "activate":
  if args.count >= 3, let h = Int(args[1]), let p = Int32(args[2]) { cmdActivate(h, p) }
case "minimize":
  if args.count >= 3, let h = Int(args[1]), let p = Int32(args[2]) { cmdMinimize(h, p) }
case "close":
  if args.count >= 3, let h = Int(args[1]), let p = Int32(args[2]) { cmdClose(h, p) }
case "apps":
  cmdApps()
case "trash":
  cmdTrash()
case "empty-trash":
  cmdEmptyTrash()
case "dock-hide":
  cmdDockHide((args.dropFirst().first ?? "0") == "1")
case "lock":
  cmdLock()
case "media":
  if args.count >= 2 { cmdMediaKey(args[1]) }
case "combo":
  cmdCombo(Array(args.dropFirst()))
default:
  fputs("Användning: dockan-mac <windows|foreground|activate|minimize|close|apps|trash|empty-trash|dock-hide|lock|media|combo>\n", stderr)
  exit(1)
}
