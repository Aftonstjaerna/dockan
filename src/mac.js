'use strict';
// Mac-lagret: fönsterhantering via hjälpprogrammet dockan-mac (Swift). Samma gränssnitt som win.js.
// Hjälpprogrammet frågas ungefär var 0,7 sekund; svaren sparas så att anropen från dockan är omedelbara.
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');

const isMac = process.platform === 'darwin';
const EMPTY_FG = { hwnd: 0, title: '', own: false, fullscreen: false };
const MEDIA = { play: 16, next: 17, prev: 18, mute: 7, voldown: 1, volup: 0 };
// Tangentkombinationer som dockan använder (Windows-tangenten + X byts mot Kommando, Ctrl och Alt)
const COMBOS = {
  screenshot: { mods: ['cmd', 'shift'], code: 21 },
  emoji: { mods: ['ctrl', 'cmd'], code: 49 },
  desktop: { mods: [], code: 103 },
  taskview: { mods: ['ctrl'], code: 126 },
};

let child = null; let buf = ''; let seq = 0; let timer = null;
const state = { windows: [], fg: EMPTY_FG, trusted: true, rects: new Map(), minimized: new Map() };

const helperPath = () => path.join(__dirname, 'bin', 'dockan-mac').replace('app.asar', 'app.asar.unpacked');

function onMsg(m) {
  if (m.trusted !== undefined) state.trusted = m.trusted;
  if (Array.isArray(m.windows)) {
    state.windows = m.windows;
    state.rects = new Map(m.windows.map((w) => [w.hwnd, w.rect]));
    state.minimized = new Map(m.windows.map((w) => [w.hwnd, !!w.min]));
    state.fg = m.fg || EMPTY_FG;
  }
}

function start() {
  if (child || !isMac) return;
  try {
    child = spawn(helperPath(), [], { stdio: ['pipe', 'pipe', 'ignore'] });
  } catch {
    child = null;
    return;
  }
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { onMsg(JSON.parse(line)); } catch { /* ofullständig rad */ }
    }
  });
  child.stdin.on('error', () => {});
  child.on('error', () => { child = null; });
  child.on('exit', () => { child = null; buf = ''; setTimeout(start, 2000); });
  if (!timer) timer = setInterval(() => send('state'), 700);
}

function send(cmd, args = {}) {
  start();
  if (child && child.stdin.writable) child.stdin.write(JSON.stringify({ id: ++seq, cmd, ...args }) + '\n');
}

// Nätverkstrafik: summerar byte per gränssnitt med netstat (Link-raderna, utan loopback)
function netCounters(cb) {
  execFile('netstat', ['-ib'], { timeout: 4000, maxBuffer: 4e6 }, (err, out) => {
    if (err || !out) return cb(null);
    let rx = 0; let tx = 0; let name = '';
    for (const line of out.split('\n').slice(1)) {
      const c = line.trim().split(/\s+/);
      if (c.length < 10 || !c[2] || !c[2].startsWith('<Link#')) continue;
      if (c[0] === 'lo0' || c[0].startsWith('utun') || c[0].startsWith('gif') || c[0].startsWith('stf')) continue;
      if (!name && c[0].startsWith('en')) name = c[0];
      rx += Number(c[6]) || 0; tx += Number(c[9]) || 0;
    }
    cb({ rx, tx, name: name || 'Nätverk' });
  });
}

// Musik: frågar Music eller Spotify om spåret. Startar inga appar (”is running” startar dem inte).
const NOW_PLAYING = `
set out to ""
if application "Music" is running then
  try
    tell application "Music" to if player state is not stopped then set out to (name of current track) & "|" & (artist of current track) & "|" & ((player state as string) is "playing")
  end try
end if
if out is "" and application "Spotify" is running then
  try
    tell application "Spotify" to if player state is not stopped then set out to (name of current track) & "|" & (artist of current track) & "|" & ((player state as string) is "playing")
  end try
end if
return out`;
function nowPlaying(cb) {
  execFile('osascript', ['-e', NOW_PLAYING], { timeout: 4000 }, (err, out) => {
    const s = (out || '').trim();
    if (err || !s) return cb({ title: '', artist: '', playing: false });
    const [title, artist, playing] = s.split('|');
    cb({ title: title || '', artist: artist || '', playing: playing === 'true' });
  });
}

module.exports = {
  isWin: false,
  isMac,
  listWindows: () => state.windows.map(({ hwnd, title, exe, cls, rect, min }) => ({ hwnd, title, exe, cls, rect, min })),
  foreground: () => ({ ...state.fg }),
  activate: (h) => send('activate', { hwnd: Number(h) }),
  minimize: (h) => send('minimize', { hwnd: Number(h) }),
  isMinimized: (h) => !!state.minimized.get(Number(h)),
  rectOf: (h) => state.rects.get(Number(h)) || null,
  close: (h) => send('close', { hwnd: Number(h) }),
  pin() {}, reserve() {}, unreserve() {}, setTaskbarHidden() {}, allowForeground() {},
  mediaKey: (k) => { if (MEDIA[k] !== undefined) send('media', { code: MEDIA[k] }); },
  combo: (name) => { const k = COMBOS[name]; if (k) send('key', { mods: k.mods, code: k.code }); },
  clipboardSecret: () => false,
  quickSettings: () => execFile('open', ['x-apple.systempreferences:com.apple.ControlCenter-Settings.extension']),
  recycleInfo() {
    try {
      const items = fs.readdirSync(path.join(os.homedir(), '.Trash')).filter((n) => !n.startsWith('.')).length;
      return { items, size: 0 };
    } catch { return { items: 0, size: 0 }; }
  },
  emptyRecycle: (done) => execFile('osascript', ['-e', 'tell application "Finder" to empty the trash'], () => done && done()),
  // Ctrl+Kommando+Q låser skärmen
  lock: () => send('key', { mods: ['ctrl', 'cmd'], code: 12 }),
  sleep: () => execFile('osascript', ['-e', 'tell application "System Events" to sleep']),
  shutdown: () => execFile('osascript', ['-e', 'tell application "System Events" to shut down']),
  restart: () => execFile('osascript', ['-e', 'tell application "System Events" to restart']),
  logoff: () => execFile('osascript', ['-e', 'tell application "System Events" to log out']),
  trusted: () => state.trusted,
  netCounters,
  nowPlaying,
  start,
};
