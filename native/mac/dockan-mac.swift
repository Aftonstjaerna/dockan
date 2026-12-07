// Dockans hjälpprogram för Mac. Läser en JSON-rad per kommando från stdin och svarar med en JSON-rad på stdout.
// Fönsterlistning, växling, minimering, tangenter och mediaknappar. Kräver behörigheten Tillgänglighet.
import Cocoa
import ApplicationServices

var idByHash: [Int: Int] = [:]
var elementById: [Int: AXUIElement] = [:]
var nextId = 1

func idFor(_ el: AXUIElement) -> Int {
    let h = Int(CFHash(el))
    if let id = idByHash[h] {
        elementById[id] = el
        return id
    }
    let id = nextId
    nextId += 1
    idByHash[h] = id
    elementById[id] = el
    return id
}

func attr(_ el: AXUIElement, _ name: String) -> CFTypeRef? {
    var v: CFTypeRef?
    guard AXUIElementCopyAttributeValue(el, name as CFString, &v) == .success else { return nil }
    return v
}

func pointOf(_ el: AXUIElement) -> CGPoint? {
    guard let v = attr(el, kAXPositionAttribute as String) else { return nil }
    var p = CGPoint.zero
    guard AXValueGetValue(v as! AXValue, .cgPoint, &p) else { return nil }
    return p
}

func sizeOf(_ el: AXUIElement) -> CGSize? {
    guard let v = attr(el, kAXSizeAttribute as String) else { return nil }
    var s = CGSize.zero
    guard AXValueGetValue(v as! AXValue, .cgSize, &s) else { return nil }
    return s
}

func listWindows() -> [[String: Any]] {
    var out: [[String: Any]] = []
    for app in NSWorkspace.shared.runningApplications where app.activationPolicy == .regular && app.processIdentifier != getpid() {
        let axApp = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(axApp, 0.4)
        guard let wins = attr(axApp, kAXWindowsAttribute as String) as? [AXUIElement] else { continue }
        for w in wins {
            guard let title = attr(w, kAXTitleAttribute as String) as? String, !title.isEmpty else { continue }
            guard let p = pointOf(w), let s = sizeOf(w), s.width >= 2, s.height >= 2 else { continue }
            let minimized = (attr(w, kAXMinimizedAttribute as String) as? Bool) ?? false
            out.append([
                "hwnd": idFor(w),
                "title": title,
                "exe": app.bundleURL?.path ?? "",
                "cls": app.localizedName ?? "",
                "pid": Int(app.processIdentifier),
                "rect": ["x": Int(p.x), "y": Int(p.y), "w": Int(s.width), "h": Int(s.height)],
                "min": minimized,
            ])
        }
    }
    return out
}

func foreground() -> [String: Any] {
    guard let app = NSWorkspace.shared.frontmostApplication else {
        return ["hwnd": 0, "title": "", "own": false, "fullscreen": false]
    }
    let own = app.processIdentifier == getpid()
    var hwnd = 0
    var title = app.localizedName ?? ""
    var full = false
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    AXUIElementSetMessagingTimeout(axApp, 0.3)
    if let fv = attr(axApp, kAXFocusedWindowAttribute as String) {
        let w = fv as! AXUIElement
        hwnd = idFor(w)
        if let t = attr(w, kAXTitleAttribute as String) as? String, !t.isEmpty { title = t }
        if let s = sizeOf(w), let screen = NSScreen.main {
            full = s.width >= screen.frame.width && s.height >= screen.frame.height
        }
    }
    return ["hwnd": hwnd, "title": title, "own": own, "fullscreen": full, "pid": Int(app.processIdentifier)]
}

func activate(_ id: Int) {
    guard let el = elementById[id] else { return }
    var pid: pid_t = 0
    AXUIElementGetPid(el, &pid)
    if let app = NSRunningApplication(processIdentifier: pid) {
        app.activate(options: [.activateIgnoringOtherApps])
    }
    AXUIElementSetAttributeValue(el, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
    AXUIElementSetAttributeValue(el, kAXMainAttribute as CFString, kCFBooleanTrue)
    AXUIElementPerformAction(el, kAXRaiseAction as CFString)
}

func minimize(_ id: Int) {
    guard let el = elementById[id] else { return }
    AXUIElementSetAttributeValue(el, kAXMinimizedAttribute as CFString, kCFBooleanTrue)
}

func closeWindow(_ id: Int) {
    guard let el = elementById[id], let button = attr(el, kAXCloseButtonAttribute as String) else { return }
    AXUIElementPerformAction(button as! AXUIElement, kAXPressAction as CFString)
}

func key(_ mods: [String], _ code: Int) {
    var flags = CGEventFlags()
    for m in mods {
        switch m {
        case "cmd": flags.insert(.maskCommand)
        case "ctrl": flags.insert(.maskControl)
        case "alt": flags.insert(.maskAlternate)
        case "shift": flags.insert(.maskShift)
        default: break
        }
    }
    for down in [true, false] {
        let ev = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(code), keyDown: down)
        ev?.flags = flags
        ev?.post(tap: .cghidEventTap)
    }
}

// Systemtangenter (spela, nästa, ljud) skickas som NX-händelser, samma sätt som tangentbordet gör.
func media(_ code: Int) {
    for down in [true, false] {
        let state = down ? 0xA : 0xB
        let data1 = (code << 16) | (state << 8)
        if let ev = NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: 0xa00), timestamp: 0, windowNumber: 0, context: nil, subtype: 8, data1: data1, data2: -1) {
            ev.cgEvent?.post(tap: .cghidEventTap)
        }
    }
}

func reply(_ obj: [String: Any]) {
    if let data = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: data, encoding: .utf8) {
        print(s)
        fflush(stdout)
    }
}

// Frågar efter Tillgänglighet en gång; macOS visar dialogrutan första gången.
let prompt = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
reply(["trusted": AXIsProcessTrustedWithOptions(prompt)])

while let line = readLine() {
    guard let data = line.data(using: .utf8),
          let cmd = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { continue }
    let id = cmd["id"] ?? 0
    switch (cmd["cmd"] as? String) ?? "" {
    case "state":
        reply(["id": id, "windows": listWindows(), "fg": foreground(), "trusted": AXIsProcessTrusted()])
    case "activate":
        if let h = cmd["hwnd"] as? Int { activate(h) }
    case "minimize":
        if let h = cmd["hwnd"] as? Int { minimize(h) }
    case "close":
        if let h = cmd["hwnd"] as? Int { closeWindow(h) }
    case "key":
        key((cmd["mods"] as? [String]) ?? [], (cmd["code"] as? Int) ?? -1)
    case "media":
        if let c = cmd["code"] as? Int { media(c) }
    default:
        break
    }
}
