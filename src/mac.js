'use strict';
// macOS-lagret (Apple Silicon / ARM64): använder den inbyggda Swift-hjälparen dockan-mac
// med reservvägar i Node/osascript om binären inte är byggd ännu.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const isWin = false;
const isMac = process.platform === 'darwin';

if (!isMac) {
  const demo = ['Safari', 'Anteckningar'];
  module.exports = {
    isWin,
    isMac,
    listWindows: () => [{ hwnd: 1, title: 'Matteplanering – ' + demo[0], exe: 'demo:safari', cls: 'Demo', pid: 0, minimized: false }],
    foreground: () => ({ hwnd: 1, title: 'Skrivbordet', fullscreen: false, own: false }),
    activate() {},
    minimize() {},
    isMinimized: () => false,
    close() {},
    pin() {},
    reserve() {},
    unreserve() {},
    setTaskbarHidden() {},
    mediaKey() {},
    combo() {},
    clipboardSecret: () => false,
    allowForeground() {},
    quickSettings() {},
    recycleInfo: () => ({ items: 3, size: 48_300_000 }),
    emptyRecycle(done) { if (done) done(); },
    lock() {},
    scanApps: () => [],
    defaultPinned: (apps) => (apps || []).slice(0, 3),
    iconFor: async () => null,
    power() {},
    openTrash() {},
    openSystemSettings() {},
    nowPlaying: async () => ({ title: '', artist: '', playing: false }),
    recentFiles: () => [],
    KEYS: {},
  };
} else {
  const helperPath = () => path.join(__dirname, 'bin', 'dockan-mac').replace('app.asar', 'app.asar.unpacked');
  const hasHelper = () => {
    try { return fs.existsSync(helperPath()); } catch { return false; }
  };

  function runHelperSync(args, timeout = 1500) {
    if (!hasHelper()) return null;
    try {
      return execFileSync(helperPath(), args, { encoding: 'utf8', timeout, maxBuffer: 4e6 }).trim();
    } catch {
      return null;
    }
  }

  function runHelperJsonSync(args, fallback, timeout = 1500) {
    const out = runHelperSync(args, timeout);
    if (!out) return fallback;
    try { return JSON.parse(out); } catch { return fallback; }
  }

  function runHelperAsync(args, cb) {
    if (hasHelper()) {
      execFile(helperPath(), args, { timeout: 10000, maxBuffer: 4e6 }, (err, out) => {
        if (cb) cb(err, out);
      });
      return true;
    }
    return false;
  }

  // Karta från fönster-ID (CGWindowNumber) till pid och minimeringsstatus
  const winPidMap = new Map();
  const winMinMap = new Map();

  function listWindows() {
    let raw = runHelperJsonSync(['windows'], null);
    if (!raw) {
      // Reservväg med JXA om dockan-mac inte är kompilerad
      try {
        const jxa = 'const se=Application("System Events");JSON.stringify(se.applicationProcesses.whose({backgroundOnly:false})().flatMap(p=>{try{const pid=p.unixId();return p.windows().map((w,i)=>({hwnd:pid*1000+i,pid,title:w.name()||p.name(),exe:"",cls:p.bundleIdentifier()||p.name(),minimized:false}))}catch(e){return[]}}))';
        const out = execFileSync('osascript', ['-l', 'JavaScript', '-e', jxa], { encoding: 'utf8', timeout: 2000 });
        raw = JSON.parse(out);
      } catch {
        raw = [];
      }
    }
    const out = [];
    winPidMap.clear();
    winMinMap.clear();
    for (const w of raw) {
      if (!w || w.pid === process.pid) continue;
      winPidMap.set(w.hwnd, w.pid);
      winMinMap.set(w.hwnd, !!w.minimized);
      out.push({
        hwnd: Number(w.hwnd),
        pid: Number(w.pid || 0),
        title: String(w.title || ''),
        exe: String(w.exe || ''),
        cls: String(w.cls || w.bundleId || ''),
        bundleId: String(w.bundleId || ''),
        minimized: !!w.minimized,
      });
    }
    return out;
  }

  function foreground() {
    const fg = runHelperJsonSync(['foreground'], null);
    if (fg) {
      return {
        hwnd: Number(fg.hwnd || 0),
        title: String(fg.title || 'Skrivbordet'),
        fullscreen: !!fg.fullscreen,
        own: fg.pid === process.pid,
      };
    }
    return { hwnd: 0, title: 'Skrivbordet', fullscreen: false, own: false };
  }

  function pidFor(hwnd) {
    let pid = winPidMap.get(hwnd);
    if (!pid) {
      listWindows();
      pid = winPidMap.get(hwnd);
    }
    return pid || 0;
  }

  function activate(hwnd) {
    const pid = pidFor(hwnd);
    if (!pid) return false;
    if (runHelperSync(['activate', String(hwnd), String(pid)]) !== null) return true;
    try {
      execFile('osascript', ['-e', `tell application "System Events" to set frontmost of first process whose unix id is ${pid} to true`]);
      return true;
    } catch {
      return false;
    }
  }

  function minimize(hwnd) {
    const pid = pidFor(hwnd);
    if (!pid) return;
    runHelperAsync(['minimize', String(hwnd), String(pid)]);
  }

  function isMinimized(hwnd) {
    return !!winMinMap.get(hwnd);
  }

  function close(hwnd) {
    const pid = pidFor(hwnd);
    if (!pid) return;
    runHelperAsync(['close', String(hwnd), String(pid)]);
  }

  // macOS hanterar överläggsfönster och skärmyta själv via panel/alwaysOnTop
  function pin() {}
  function reserve() {}
  function unreserve() {}

  let lastDockHide = null;
  function setTaskbarHidden(hide) {
    const want = !!hide;
    if (lastDockHide === want) return;
    lastDockHide = want;
    if (!runHelperAsync(['dock-hide', want ? '1' : '0'])) {
      execFile('defaults', ['write', 'com.apple.dock', 'autohide', '-bool', want ? 'true' : 'false'], () => {
        execFile('killall', ['Dock'], () => {});
      });
    }
  }

  function mediaKey(k) {
    if (!['play', 'next', 'prev', 'mute', 'voldown', 'volup'].includes(k)) return;
    if (!runHelperAsync(['media', k])) {
      const osa = {
        mute: 'set volume with output muted',
        voldown: 'set volume output volume ((output volume of (get volume settings)) - 6)',
        volup: 'set volume output volume ((output volume of (get volume settings)) + 6)',
        play: 'tell application "Music" to playpause',
        next: 'tell application "Music" to next track',
        prev: 'tell application "Music" to previous track',
      }[k];
      if (osa) execFile('osascript', ['-e', osa], () => {});
    }
  }

  // macOS tangentkombinationer (CGKeyCode):
  // Skärmavbild: Cmd+Shift+4 (keycode 21), Emoji: Ctrl+Cmd+Space (49), Skrivbord: F11 (103), Mission Control: Ctrl+Up (126)
  const KEYS = {
    screenshot: ['cmd', 'shift', '21'],
    emoji: ['ctrl', 'cmd', '49'],
    desktop: ['103'],
    taskview: ['ctrl', '126'],
  };

  // Mappning om anroparen skickar Windows virtuella tangentkoder från main.js
  const WIN_VK_FALLBACK = {
    '91,16,83': KEYS.screenshot,
    '91,190': KEYS.emoji,
    '91,68': KEYS.desktop,
    '91,9': KEYS.taskview,
  };

  function combo(keys) {
    if (!Array.isArray(keys) || !keys.length) return;
    const mapped = typeof keys[0] === 'number' ? (WIN_VK_FALLBACK[keys.join(',')] || keys.map(String)) : keys.map(String);
    runHelperAsync(['combo', ...mapped]);
  }

  // Lösenordshanterare på macOS använder NSPasteboard-typer för känsligt innehåll
  const SECRET_TYPES = [
    'org.nspasteboard.ConcealedType',
    'org.nspasteboard.TransientType',
    'org.nspasteboard.AutoGeneratedType',
    'com.agilebits.onepassword',
  ];
  function clipboardSecret() {
    try {
      const { clipboard } = require('electron');
      const formats = clipboard.availableFormats();
      return SECRET_TYPES.some((t) => formats.includes(t));
    } catch {
      return false;
    }
  }

  function allowForeground() {}

  function quickSettings() {
    execFile('open', ['-b', 'com.apple.systempreferences'], () => {});
  }

  function recycleInfo() {
    const info = runHelperJsonSync(['trash'], null);
    if (info && typeof info.items === 'number') return info;
    // Snabb reserv i Node om binären saknas
    try {
      const trashDir = path.join(os.homedir(), '.Trash');
      const entries = fs.readdirSync(trashDir).filter((n) => !n.startsWith('.'));
      let size = 0;
      for (const n of entries) {
        try { size += fs.statSync(path.join(trashDir, n)).size; } catch { /* ignorera */ }
      }
      return { items: entries.length, size };
    } catch {
      return { items: 0, size: 0 };
    }
  }

  function emptyRecycle(done) {
    if (!runHelperAsync(['empty-trash'], () => done && done())) {
      execFile('osascript', ['-e', 'tell application "Finder" to empty trash'], () => done && done());
    }
  }

  function lock() {
    if (!runHelperAsync(['lock'])) {
      execFile('pmset', ['displaysleepnow'], () => {});
    }
  }

  /* ---------- macOS-specifika hjälpare för main.js ---------- */

  function scanApps() {
    const list = runHelperJsonSync(['apps'], null, 4000);
    if (Array.isArray(list) && list.length) {
      return list.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    }
    // Reserv i Node om dockan-mac inte finns ännu
    const out = [];
    const seen = new Set();
    const walkApps = (dir, depth = 0) => {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.name.endsWith('.app')) {
          if (seen.has(full)) continue;
          seen.add(full);
          const name = e.name.replace(/\.app$/i, '');
          const macosDir = path.join(full, 'Contents', 'MacOS');
          let exe = '';
          try {
            const bins = fs.readdirSync(macosDir);
            if (bins.includes(name)) exe = path.join(macosDir, name);
            else if (bins.length) exe = path.join(macosDir, bins[0]);
          } catch { /* ingen MacOS-mapp */ }
          out.push({ name, path: full, exe, bundleId: '' });
        } else if (e.isDirectory() && depth < 2 && !e.name.startsWith('.')) {
          walkApps(full, depth + 1);
        }
      }
    };
    for (const d of ['/Applications', '/System/Applications', path.join(os.homedir(), 'Applications')]) walkApps(d);
    return out.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  }

  function defaultPinned(apps = []) {
    const wanted = [
      ['Finder', '/System/Library/CoreServices/Finder.app', '/System/Library/CoreServices/Finder.app/Contents/MacOS/Finder'],
      ['Safari', '/Applications/Safari.app', '/Applications/Safari.app/Contents/MacOS/Safari'],
      ['Google Chrome', '/Applications/Google Chrome.app', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
      ['Terminal', '/System/Applications/Utilities/Terminal.app', '/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal'],
      ['Systeminställningar', '/System/Applications/System Settings.app', '/System/Applications/System Settings.app/Contents/MacOS/System Settings'],
    ];
    const out = [];
    for (const [name, p, exe] of wanted) {
      const hit = apps.find((a) => a.path === p);
      if (hit) out.push({ name: hit.name, path: hit.path, exe: hit.exe });
      else if (fs.existsSync(p)) out.push({ name, path: p, exe: fs.existsSync(exe) ? exe : '' });
    }
    return out;
  }

  async function iconFor(file, electronApp) {
    if (!file || !electronApp) return null;
    try {
      const img = await electronApp.getFileIcon(file, { size: 'large' });
      return img.isEmpty() ? null : img.toDataURL();
    } catch {
      return null;
    }
  }

  function power(action, dialog) {
    if (action === 'lock') { lock(); return; }
    const scripts = {
      sleep: ['pmset', ['sleepnow']],
      shutdown: ['osascript', ['-e', 'tell application "System Events" to shut down']],
      restart: ['osascript', ['-e', 'tell application "System Events" to restart']],
      logoff: ['osascript', ['-e', 'tell application "System Events" to log out']],
    };
    const cmd = scripts[action];
    if (!cmd) return;
    execFile(cmd[0], cmd[1], (e) => {
      if (e && dialog) dialog.showErrorBox('Dockan', 'macOS kunde inte utföra åtgärden.\n' + e.message);
    });
  }

  function openTrash() {
    execFile('open', [path.join(os.homedir(), '.Trash')], () => {});
  }

  // Översätter Windows ms-settings:-länkar eller macOS-paneler till Systeminställningar
  const SETTINGS_MAP = {
    'ms-settings:': 'x-apple.systempreferences:',
    'ms-settings:network': 'x-apple.systempreferences:com.apple.Network-Settings.extension',
    'ms-settings:network-wifi': 'x-apple.systempreferences:com.apple.wifi-settings-extension',
    'ms-settings:bluetooth': 'x-apple.systempreferences:com.apple.BluetoothSettings',
    'ms-settings:sound': 'x-apple.systempreferences:com.apple.Sound-Settings.extension',
    'ms-settings:display': 'x-apple.systempreferences:com.apple.Displays-Settings.extension',
    'ms-settings:batterysaver': 'x-apple.systempreferences:com.apple.Battery-Settings.extension',
    'ms-settings:personalization': 'x-apple.systempreferences:com.apple.Appearance-Settings.extension',
    'ms-settings:windowsupdate': 'x-apple.systempreferences:com.apple.Software-Update-Settings.extension',
  };
  function openSystemSettings(uri) {
    const target = SETTINGS_MAP[uri] || (String(uri || '').startsWith('x-apple.systempreferences:') ? uri : 'x-apple.systempreferences:');
    execFile('open', [target], () => {});
  }

  function nowPlaying() {
    return new Promise((resolve) => {
      const jxa = `
        function check(name) {
          try {
            const app = Application(name);
            if (!app.running()) return null;
            const st = String(app.playerState());
            if (st !== 'playing' && st !== 'paused') return null;
            const t = app.currentTrack();
            return { title: String(t.name() || ''), artist: String(t.artist() || ''), playing: st === 'playing' };
          } catch (e) { return null; }
        }
        JSON.stringify(check('Spotify') || check('Music') || { title: '', artist: '', playing: false });
      `;
      execFile('osascript', ['-l', 'JavaScript', '-e', jxa], { timeout: 1500 }, (err, out) => {
        if (err) { resolve({ title: '', artist: '', playing: false }); return; }
        try { resolve(JSON.parse(out)); } catch { resolve({ title: '', artist: '', playing: false }); }
      });
    });
  }

  function recentFiles() {
    const dirs = [path.join(os.homedir(), 'Documents'), path.join(os.homedir(), 'Desktop')];
    const items = [];
    for (const dir of dirs) {
      let entries = [];
      try { entries = fs.readdirSync(dir); } catch { continue; }
      for (const n of entries) {
        if (n.startsWith('.')) continue;
        const p = path.join(dir, n);
        try {
          const s = fs.statSync(p);
          if (s.isFile()) items.push({ name: n, path: p, time: s.mtimeMs });
        } catch { /* ignorera */ }
      }
    }
    return items.sort((a, b) => b.time - a.time).slice(0, 6);
  }

  module.exports = {
    isWin,
    isMac,
    listWindows,
    foreground,
    activate,
    minimize,
    isMinimized,
    close,
    pin,
    reserve,
    unreserve,
    setTaskbarHidden,
    mediaKey,
    combo,
    clipboardSecret,
    allowForeground,
    quickSettings,
    recycleInfo,
    emptyRecycle,
    lock,
    scanApps,
    defaultPinned,
    iconFor,
    power,
    openTrash,
    openSystemSettings,
    nowPlaying,
    recentFiles,
    KEYS,
  };
}
