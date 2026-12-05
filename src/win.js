'use strict';
// Windows-lagret: direkta anrop till Win32 via koffi. På andra system används demodata.
const isWin = process.platform === 'win32';

if (!isWin) {
  const demo = ['Google Chrome', 'Anteckningar'];
  module.exports = {
    isWin,
    listWindows: () => [{ hwnd: 1, pid: 1234, title: 'Matteplanering – ' + demo[0], exe: 'demo:chrome', cls: 'Demo' }],
    foreground: () => ({ hwnd: 1, title: 'Skrivbordet', fullscreen: false }),
    activate() {}, minimize() {}, isMinimized: () => false, close() {}, pin() {}, reserve() {}, unreserve() {}, setTaskbarHidden() {},
    mediaKey() {}, combo() {}, clipboardSecret: () => false, clipboardSeq: () => 0, allowForeground() {}, quickSettings() {},
    recycleInfo: () => ({ items: 3, size: 48_300_000 }), emptyRecycle() {}, lock() {},
    fileVersion: () => null, processMemory: () => ({}), pidsOf: () => [],
  };
} else {
  const koffi = require('koffi');
  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');
  const shell32 = koffi.load('shell32.dll');
  const dwm = koffi.load('dwmapi.dll');
  const versionDll = koffi.load('version.dll');
  const psapi = koffi.load('psapi.dll');

  koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
  koffi.struct('APPBARDATA', {
    cbSize: 'uint32', hWnd: 'intptr_t', uCallbackMessage: 'uint32', uEdge: 'uint32', rc: 'RECT', lParam: 'intptr_t',
  });
  koffi.struct('SHQUERYRBINFO', { cbSize: 'uint32', i64Size: 'int64', i64NumItems: 'int64' });
  koffi.struct('MONITORINFO', { cbSize: 'uint32', rcMonitor: 'RECT', rcWork: 'RECT', dwFlags: 'uint32' });
  koffi.struct('PROCESS_MEMORY_COUNTERS', {
    cb: 'uint32', PageFaultCount: 'uint32', PeakWorkingSetSize: 'size_t', WorkingSetSize: 'size_t',
    QuotaPeakPagedPoolUsage: 'size_t', QuotaPagedPoolUsage: 'size_t', QuotaPeakNonPagedPoolUsage: 'size_t',
    QuotaNonPagedPoolUsage: 'size_t', PagefileUsage: 'size_t', PeakPagefileUsage: 'size_t',
  });

  const f = (lib, sig) => lib.func(sig);
  const FindWindowExW = f(user32, 'intptr_t __stdcall FindWindowExW(intptr_t p, intptr_t c, str16 cls, str16 title)');
  const IsWindowVisible = f(user32, 'int __stdcall IsWindowVisible(intptr_t h)');
  const SetWindowPos = f(user32, 'int __stdcall SetWindowPos(intptr_t h, intptr_t after, int x, int y, int cx, int cy, uint32 flags)');
  const IsZoomed = f(user32, 'int __stdcall IsZoomed(intptr_t h)');
  const IsIconic = f(user32, 'int __stdcall IsIconic(intptr_t h)');
  const GetWindow = f(user32, 'intptr_t __stdcall GetWindow(intptr_t h, uint32 cmd)');
  const GetWindowLongW = f(user32, 'int32 __stdcall GetWindowLongW(intptr_t h, int idx)');
  const GetWindowTextW = f(user32, 'int __stdcall GetWindowTextW(intptr_t h, void *buf, int max)');
  const GetClassNameW = f(user32, 'int __stdcall GetClassNameW(intptr_t h, void *buf, int max)');
  const GetWindowThreadProcessId = f(user32, 'uint32 __stdcall GetWindowThreadProcessId(intptr_t h, _Out_ uint32 *pid)');
  const GetForegroundWindow = f(user32, 'intptr_t __stdcall GetForegroundWindow()');
  const SetForegroundWindow = f(user32, 'int __stdcall SetForegroundWindow(intptr_t h)');
  const ShowWindow = f(user32, 'int __stdcall ShowWindow(intptr_t h, int cmd)');
  const PostMessageW = f(user32, 'int __stdcall PostMessageW(intptr_t h, uint32 msg, uintptr_t w, intptr_t l)');
  const GetWindowRect = f(user32, 'int __stdcall GetWindowRect(intptr_t h, _Out_ RECT *r)');
  const MonitorFromWindow = f(user32, 'intptr_t __stdcall MonitorFromWindow(intptr_t h, uint32 flags)');
  const GetMonitorInfoW = f(user32, 'int __stdcall GetMonitorInfoW(intptr_t m, _Inout_ MONITORINFO *mi)');
  const keybd_event = f(user32, 'void __stdcall keybd_event(uint8 vk, uint8 scan, uint32 flags, uintptr_t extra)');
  const SwitchToThisWindow = f(user32, 'void __stdcall SwitchToThisWindow(intptr_t h, int altTab)');
  const AttachThreadInput = f(user32, 'int __stdcall AttachThreadInput(uint32 from, uint32 to, int attach)');
  const BringWindowToTop = f(user32, 'int __stdcall BringWindowToTop(intptr_t h)');
  const IsHungAppWindow = f(user32, 'int __stdcall IsHungAppWindow(intptr_t h)');
  const GetClipboardSequenceNumber = f(user32, 'uint32 __stdcall GetClipboardSequenceNumber()');
  const GetCurrentThreadId = f(kernel32, 'uint32 __stdcall GetCurrentThreadId()');
  const AllowSetForegroundWindow = f(user32, 'int __stdcall AllowSetForegroundWindow(uint32 pid)');
  const LockWorkStation = f(user32, 'int __stdcall LockWorkStation()');
  const RegisterClipboardFormatW = f(user32, 'uint32_t __stdcall RegisterClipboardFormatW(str16 name)');
  const IsClipboardFormatAvailable = f(user32, 'int __stdcall IsClipboardFormatAvailable(uint32_t format)');
  const OpenProcess = f(kernel32, 'intptr_t __stdcall OpenProcess(uint32 access, int inherit, uint32 pid)');
  const CloseHandle = f(kernel32, 'int __stdcall CloseHandle(intptr_t h)');
  const QueryName = f(kernel32, 'int __stdcall QueryFullProcessImageNameW(intptr_t h, uint32 flags, void *buf, _Inout_ uint32 *size)');
  const SHAppBarMessage = f(shell32, 'uintptr_t __stdcall SHAppBarMessage(uint32 msg, _Inout_ APPBARDATA *data)');
  const SHQueryRecycleBinW = f(shell32, 'int32 __stdcall SHQueryRecycleBinW(str16 root, _Inout_ SHQUERYRBINFO *info)');
  const SHEmptyRecycleBinW = shell32.func('int32 __stdcall SHEmptyRecycleBinW(intptr_t h, str16 root, uint32 flags)');
  const DwmGetWindowAttribute = f(dwm, 'int32 __stdcall DwmGetWindowAttribute(intptr_t h, uint32 attr, _Out_ int32 *val, uint32 size)');
  const GetFileVersionInfoSizeW = f(versionDll, 'uint32 __stdcall GetFileVersionInfoSizeW(str16 file, _Out_ uint32 *handle)');
  const GetFileVersionInfoW = f(versionDll, 'int __stdcall GetFileVersionInfoW(str16 file, uint32 handle, uint32 len, void *data)');
  const VerQueryValueW = f(versionDll, 'int __stdcall VerQueryValueW(void *block, str16 sub, _Out_ void **buf, _Out_ uint32 *len)');
  const GetProcessMemoryInfo = f(psapi, 'int __stdcall GetProcessMemoryInfo(intptr_t h, _Inout_ PROCESS_MEMORY_COUNTERS *pmc, uint32 cb)');

  const wbuf = Buffer.alloc(2048);
  const text = (fn, h) => { const n = fn(h, wbuf, 1024); return wbuf.toString('utf16le', 0, n * 2); };

  const exeCache = new Map();
  function exeOf(hwnd) {
    const out = [0];
    GetWindowThreadProcessId(hwnd, out);
    const pid = out[0];
    const cached = exeCache.get(pid);
    if (cached && Date.now() - cached.t < 30000) return { pid, exe: cached.exe };
    let exe = '';
    const p = OpenProcess(0x1000, 0, pid);
    if (p) {
      const buf = Buffer.alloc(2048); const size = [1024];
      if (QueryName(p, 0, buf, size)) exe = buf.toString('utf16le', 0, size[0] * 2);
      CloseHandle(p);
    }
    exeCache.set(pid, { exe, t: Date.now() });
    return { pid, exe };
  }

  function listWindows() {
    const out = [];
    let h = 0;
    for (let i = 0; i < 3000; i++) {
      h = FindWindowExW(0, h, null, null);
      if (!h) break;
      if (!IsWindowVisible(h)) continue;
      const ex = GetWindowLongW(h, -20);
      if (ex & 0x80) continue;                                  // verktygsfönster
      if (GetWindow(h, 4) && !(ex & 0x40000)) continue;          // ägt fönster utan egen knapp
      if (ex & 0x08000000) continue;                             // aktiveras inte
      const cloaked = [0];
      DwmGetWindowAttribute(h, 14, cloaked, 4);
      if (cloaked[0]) continue;
      const title = text(GetWindowTextW, h);
      if (!title) continue;
      // osynliga hjälpfönster utan yta går inte att ta fram och får inte räknas
      const size = {};
      if (!IsIconic(h) && GetWindowRect(h, size) && (size.right - size.left < 2 || size.bottom - size.top < 2)) continue;
      const cls = text(GetClassNameW, h);
      if (cls === 'Progman' || cls === 'Shell_TrayWnd') continue;
      const { pid, exe } = exeOf(h);
      if (pid === process.pid) continue;
      out.push({ hwnd: Number(h), pid, title, exe, cls });
    }
    return out;
  }

  function foreground() {
    const h = GetForegroundWindow();
    if (!h) return { hwnd: 0, title: '', fullscreen: false };
    const cls = text(GetClassNameW, h);
    const desktop = ['Progman', 'WorkerW', 'Shell_TrayWnd'].includes(cls);
    const { pid } = exeOf(h);
    let fullscreen = false;
    // ett vanligt maximerat fönster (med namnlist) är inte helskärm, även om aktivitetsfältet är dolt
    const maximized = IsZoomed(h) && (GetWindowLongW(h, -16) & 0xC00000) === 0xC00000;
    if (!desktop && !maximized && pid !== process.pid) {
      const r = {}; const mi = { cbSize: 40, rcMonitor: {}, rcWork: {}, dwFlags: 0 };
      if (GetWindowRect(h, r) && GetMonitorInfoW(MonitorFromWindow(h, 2), mi)) {
        const m = mi.rcMonitor;
        // dwFlags 1 = primär skärm; dockan ligger bara där
        fullscreen = !!(mi.dwFlags & 1) && r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom;
      }
    }
    return { hwnd: Number(h), title: desktop ? 'Skrivbordet' : text(GetWindowTextW, h), fullscreen, own: pid === process.pid };
  }

  const threadOf = (h) => GetWindowThreadProcessId(h, [0]);
  // Windows vägrar ofta att låta ett annat program ta fokus. Flera metoder prövas i tur och ordning
  // tills fönstret verkligen ligger överst.
  function activate(h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    const done = () => Number(GetForegroundWindow()) === Number(h);
    const fg = GetForegroundWindow();
    const me = GetCurrentThreadId(); const front = threadOf(fg); const target = threadOf(h);
    AllowSetForegroundWindow(0xFFFFFFFF);
    keybd_event(0x12, 0, 0, 0); keybd_event(0x12, 0, 2, 0);       // Alt-tryck så Windows tillåter fokusbytet
    // dela inmatningskö med fönstret som har fokus nu, så att SetForegroundWindow godtas
    // hoppa över AttachThreadInput om ett fönster har hängt sig, annars fryser Dockan
    const links = [];
    if (front && front !== me && !IsHungAppWindow(fg)) links.push(front);
    if (target && target !== me && target !== front && !IsHungAppWindow(h)) links.push(target);
    for (const t of links) AttachThreadInput(me, t, 1);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    for (const t of links) AttachThreadInput(me, t, 0);
    if (done()) return true;
    SwitchToThisWindow(h, 1);
    if (done()) return true;
    // sista utvägen: lägg fönstret överst en stund
    SetWindowPos(h, -1, 0, 0, 0, 0, 0x53);
    SetWindowPos(h, -2, 0, 0, 0, 0, 0x53);
    SetForegroundWindow(h);
    return done();
  }

  // Reserverar skärmyta så att maximerade fönster inte hamnar under menyraden/dockan.
  const bars = new Map();
  function reserve(hwnd, edge, rect) {
    const data = { cbSize: koffi.sizeof('APPBARDATA'), hWnd: hwnd, uCallbackMessage: 0x8001, uEdge: edge === 'top' ? 1 : 3, rc: { ...rect }, lParam: 0 };
    if (!bars.has(hwnd)) { SHAppBarMessage(0, data); bars.set(hwnd, data); }
    const height = rect.bottom - rect.top;
    SHAppBarMessage(2, data);
    if (edge === 'top') data.rc.bottom = data.rc.top + height; else data.rc.top = data.rc.bottom - height;
    SHAppBarMessage(3, data);
  }
  function unreserve(hwnd) {
    const data = bars.get(hwnd);
    if (data) { SHAppBarMessage(1, data); bars.delete(hwnd); }
  }

  let oldTaskbarState = null; let hiddenMain = 0;
  // Utforskarens fält (huvudskärmen och eventuella andra skärmar). dockan-tray har fönster med samma klass.
  function explorerBars() {
    const out = [];
    for (const cls of ['Shell_TrayWnd', 'Shell_SecondaryTrayWnd'])
      for (let h = 0; (h = FindWindowExW(0, h, cls, null));) if (/\\explorer\.exe$/i.test(exeOf(h).exe)) out.push({ h, main: cls === 'Shell_TrayWnd' });
    return out;
  }
  // Anropas om och om igen medan fältet ska vara borta: det håller det dolt även om Windows tar fram det
  // (efter uppdatering, skärmbyte, att Utforskaren startar om eller en tryckning på Windows-tangenten).
  function setTaskbarHidden(hide) {
    const bars = explorerBars();
    if (hide) {
      for (const { h, main } of bars) {
        if (main && (oldTaskbarState === null || hiddenMain !== h)) {
          const data = { cbSize: koffi.sizeof('APPBARDATA'), hWnd: h, uCallbackMessage: 0, uEdge: 0, rc: { left: 0, top: 0, right: 0, bottom: 0 }, lParam: 0 };
          if (oldTaskbarState === null) oldTaskbarState = Number(SHAppBarMessage(4, data));
          data.lParam = 1; SHAppBarMessage(10, data);               // dölj automatiskt
          hiddenMain = h;
        }
        if (IsWindowVisible(h)) ShowWindow(h, 0);
      }
    } else if (oldTaskbarState !== null) {
      for (const { h, main } of bars) {
        if (main) { const data = { cbSize: koffi.sizeof('APPBARDATA'), hWnd: h, uCallbackMessage: 0, uEdge: 0, rc: { left: 0, top: 0, right: 0, bottom: 0 }, lParam: oldTaskbarState }; SHAppBarMessage(10, data); }
        ShowWindow(h, 5);
      }
      oldTaskbarState = null; hiddenMain = 0;
    }
  }

  // Windows knuffar undan fönster när skärmyta reserveras. Lägg tillbaka dockfönstret över hela skärmen.
  function pin(h, x, y, width, height) {
    const r = {};
    if (!GetWindowRect(h, r)) return;
    if (r.left === x && r.top === y && r.right - r.left === width && r.bottom - r.top === height) return;
    SetWindowPos(h, -1, x, y, width, height, 0x10);                 // överst, utan att ta fokus
  }

  function fileVersion(file) {
    if (!file) return null;
    try {
      const handle = [0];
      const sz = GetFileVersionInfoSizeW(file, handle);
      if (!sz) return null;
      const block = Buffer.alloc(sz);
      if (!GetFileVersionInfoW(file, 0, sz, block)) return null;
      const buf = [null]; const len = [0];
      const langs = [];
      if (VerQueryValueW(block, '\\VarFileInfo\\Translation', buf, len) && buf[0] && len[0] >= 4) {
        const tr = koffi.decode(buf[0], 'uint16', 2);
        langs.push(tr[0].toString(16).padStart(4, '0') + tr[1].toString(16).padStart(4, '0'));
      }
      langs.push('041d04b0', '040904b0', '000004b0');
      const read = (key) => {
        for (const l of langs) {
          if (VerQueryValueW(block, `\\StringFileInfo\\${l}\\${key}`, buf, len) && buf[0] && len[0] > 0) {
            const chars = koffi.decode(buf[0], 'uint16', len[0]);
            const s = Buffer.from(chars.buffer, chars.byteOffset, chars.byteLength).toString('utf16le').replace(/\0+$/, '').trim();
            if (s) return s;
          }
        }
        return '';
      };
      return {
        description: read('FileDescription'),
        version: read('FileVersion'),
        product: read('ProductName'),
        company: read('CompanyName'),
      };
    } catch { return null; }
  }

  function processMemory(pids) {
    const out = {};
    const cb = koffi.sizeof('PROCESS_MEMORY_COUNTERS');
    for (const pid of new Set(pids.filter(Boolean))) {
      const p = OpenProcess(0x1000, 0, pid);
      if (!p) continue;
      const pmc = { cb };
      if (GetProcessMemoryInfo(p, pmc, cb)) out[pid] = Number(pmc.WorkingSetSize);
      CloseHandle(p);
    }
    return out;
  }

  function pidsOf(hwnds) {
    return hwnds.map((h) => exeOf(h)).filter((x) => x.pid);
  }

  const VK = { play: 0xB3, next: 0xB0, prev: 0xB1, mute: 0xAD, voldown: 0xAE, volup: 0xAF };

  module.exports = {
    isWin, listWindows, foreground, activate, pin,
    // ett redan minimerat fönster tas fram i stället
    minimize: (h) => (IsIconic(h) ? activate(h) : ShowWindow(h, 6)),
    isMinimized: (h) => !!IsIconic(h),
    close: (h) => PostMessageW(h, 0x10, 0, 0),
    reserve, unreserve, setTaskbarHidden,
    mediaKey: (k) => { if (VK[k]) { keybd_event(VK[k], 0, 1, 0); keybd_event(VK[k], 0, 3, 0); } },
    recycleInfo() {
      const info = { cbSize: koffi.sizeof('SHQUERYRBINFO'), i64Size: 0, i64NumItems: 0 };
      if (SHQueryRecycleBinW(null, info) !== 0) return { items: 0, size: 0 };
      return { items: Number(info.i64NumItems), size: Number(info.i64Size) };
    },
    // async så att Windows bekräftelseruta inte fryser appen
    emptyRecycle: (done) => SHEmptyRecycleBinW.async(0, null, 0, () => done && done()),
    lock: () => LockWorkStation(),
    // lösenordshanterare märker det de kopierar så att det inte ska sparas
    clipboardSecret: () => ['ExcludeClipboardContentFromMonitorProcessing', 'CanIncludeInClipboardHistory'].some((n) => IsClipboardFormatAvailable(RegisterClipboardFormatW(n))),
    clipboardSeq: () => Number(GetClipboardSequenceNumber()),
    // trycker ner tangenterna i ordning och släpper dem baklänges
    combo(keys) { for (const k of keys) keybd_event(k, 0, 0, 0); for (const k of [...keys].reverse()) keybd_event(k, 0, 2, 0); },
    allowForeground: (pid) => AllowSetForegroundWindow(pid),
    // Windows-tangenten + A öppnar snabbinställningarna (nätverk, ljud, batteri)
    quickSettings() { keybd_event(0x5B, 0, 0, 0); keybd_event(0x41, 0, 0, 0); keybd_event(0x41, 0, 2, 0); keybd_event(0x5B, 0, 2, 0); },
    fileVersion, processMemory, pidsOf,
  };
}
