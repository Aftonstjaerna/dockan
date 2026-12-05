'use strict';
try { require('module').enableCompileCache?.(); } catch {}
const { app, clipboard, globalShortcut, BrowserWindow, ipcMain, screen, shell, dialog, Tray, Menu, nativeImage, session } = require('electron');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const win = process.platform === 'darwin' ? require('./mac') : require('./win');
const DEFAULTS = require('./defaults');

const MENUBAR_H = 28;
let overlay, settingsWin, tray, topBar, bottomBar, config;
let timers = [];
let apps = [];
const cache = { media: { title: '', artist: '', playing: false }, weather: null, events: [], calendarError: '', calendarAt: 0 };

/* ---------- inställningar ---------- */
const configPath = () => path.join(app.getPath('userData'), 'dockan.json');
function sanitize(raw) {
  const c = { ...structuredClone(DEFAULTS), ...(raw && typeof raw === 'object' ? raw : {}) };
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (v !== null && (typeof c[k] !== typeof v || Array.isArray(c[k]) !== Array.isArray(v) || c[k] === null)) c[k] = structuredClone(v);
  }
  c.menu = { ...DEFAULTS.menu, ...c.menu };
  c.sysShow = { ...DEFAULTS.sysShow, ...c.sysShow };
  c.countdown = { ...DEFAULTS.countdown, ...c.countdown };
  c.links = c.links.filter((l) => l && typeof l.name === 'string' && /^https?:\/\//i.test(l.url));
  if (c.startPins !== null && !Array.isArray(c.startPins)) c.startPins = null;
  const known = new Set(DEFAULTS.widgets.map((w) => w.id));
  c.widgets = c.widgets.filter((w) => w && known.has(w.id));
  for (const w of DEFAULTS.widgets) if (!c.widgets.some((x) => x.id === w.id)) c.widgets.push({ ...w });
  if (c.pinned !== null && !Array.isArray(c.pinned)) c.pinned = null;
  return c;
}
function loadConfig() {
  try { config = sanitize(JSON.parse(fs.readFileSync(configPath(), 'utf8'))); }
  catch { config = sanitize({}); }
}
function saveConfig() {
  fs.mkdirSync(path.dirname(configPath()), { recursive: true });
  fs.writeFileSync(configPath() + '.tmp', JSON.stringify(config, null, 2));
  fs.renameSync(configPath() + '.tmp', configPath());
}
function broadcast(channel, data) {
  for (const w of [overlay, settingsWin]) if (w && !w.isDestroyed()) w.webContents.send(channel, data);
}

/* ---------- program ---------- */
const lower = (s) => String(s || '').toLowerCase();
function readLnk(file) {
  try { return shell.readShortcutLink(file); } catch { return null; }
}
function appFromPath(file, name) {
  const item = { name: name || path.basename(file).replace(/\.(lnk|exe|url)$/i, ''), path: file, exe: '' };
  if (/\.lnk$/i.test(file)) item.exe = readLnk(file)?.target || '';
  else if (/\.exe$/i.test(file)) item.exe = file;
  return item;
}
function walk(dir, out, depth = 0) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && depth < 4) walk(p, out, depth + 1);
    else if (/\.(lnk|url)$/i.test(e.name) && !/uninstall|avinstallera|readme|help|hjälp|website|license/i.test(e.name)) out.push(p);
  }
}
function scanApps() {
  if (win.isMac) {
    apps = win.scanApps();
    return Promise.resolve();
  }
  if (!win.isWin) {
    apps = ['Utforskaren', 'Google Chrome', 'Microsoft Edge', 'Anteckningar', 'Kalkylatorn', 'Paint', 'Word', 'Excel', 'PowerPoint', 'Spotify', 'Teams', 'Inställningar']
      .map((name) => ({ name, path: 'demo:' + name, exe: name === 'Google Chrome' ? 'demo:chrome' : '' }));
    return Promise.resolve();
  }
  const files = [];
  walk(path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs'), files);
  walk(path.join(app.getPath('appData'), 'Microsoft\\Windows\\Start Menu\\Programs'), files);
  const byName = new Map();
  for (const f of files) { const a = appFromPath(f); byName.set(lower(a.name), a); }
  apps = [...byName.values()];
  // Butiksappar (Kalkylatorn, Foton m.fl.) saknar genvägar och hämtas via Get-StartApps
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json -Compress'],
    { windowsHide: true, timeout: 20000, maxBuffer: 4e6 }, (err, out) => {
      try {
        for (const a of [].concat(JSON.parse(out))) {
          if (a.AppID.includes('!') && !byName.has(lower(a.Name))) apps.push({ name: a.Name, path: 'shell:AppsFolder\\' + a.AppID, exe: '' });
        }
      } catch { /* listan blir då utan butiksappar */ }
      apps.sort((a, b) => a.name.localeCompare(b.name, 'sv'));
      resolve();
    });
  });
}
function defaultPinned() {
  if (win.isMac) return win.defaultPinned(apps);
  if (!win.isWin) return apps.slice(0, 3);
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const wanted = [
    ['Utforskaren', path.join(process.env.WINDIR || 'C:\\Windows', 'explorer.exe')],
    ['Google Chrome', path.join(pf, 'Google\\Chrome\\Application\\chrome.exe')],
    ['Google Chrome', path.join(pf86, 'Google\\Chrome\\Application\\chrome.exe')],
    ['Microsoft Edge', path.join(pf86, 'Microsoft\\Edge\\Application\\msedge.exe')],
  ];
  const out = [];
  for (const [name, p] of wanted) if (fs.existsSync(p) && !out.some((a) => a.name === name)) out.push({ name, path: p, exe: p });
  return out;
}

const iconCache = new Map();
const appsCachePath = () => path.join(app.getPath('userData'), 'apps-cache.json');
const iconsCachePath = () => path.join(app.getPath('userData'), 'icons-cache.json');
function loadAppsCache() {
  try {
    const data = JSON.parse(fs.readFileSync(appsCachePath(), 'utf8'));
    if (Array.isArray(data)) apps = data.filter((a) => a && typeof a.name === 'string' && typeof a.path === 'string');
  } catch { /* ingen cache ännu */ }
}
function saveAppsCache() {
  try {
    fs.mkdirSync(path.dirname(appsCachePath()), { recursive: true });
    fs.writeFileSync(appsCachePath() + '.tmp', JSON.stringify(apps));
    fs.renameSync(appsCachePath() + '.tmp', appsCachePath());
  } catch {}
}
function loadIconsCache() {
  try {
    const data = JSON.parse(fs.readFileSync(iconsCachePath(), 'utf8'));
    if (data && typeof data === 'object') {
      for (const [k, v] of Object.entries(data)) if (typeof v === 'string' && v.startsWith('data:')) iconCache.set(k, v);
    }
  } catch { /* ingen ikoncache ännu */ }
}
let iconsSaveTimer = null;
function scheduleSaveIcons() {
  if (iconsSaveTimer) return;
  iconsSaveTimer = setTimeout(() => {
    iconsSaveTimer = null;
    try {
      const out = {};
      for (const [k, v] of iconCache) if (typeof v === 'string' && v.startsWith('data:')) out[k] = v;
      fs.mkdirSync(path.dirname(iconsCachePath()), { recursive: true });
      fs.writeFileSync(iconsCachePath() + '.tmp', JSON.stringify(out));
      fs.renameSync(iconsCachePath() + '.tmp', iconsCachePath());
    } catch {}
  }, 2000);
}
const helperExe = () => path.join(__dirname, 'bin', 'dockan-helper.exe').replace('app.asar', 'app.asar.unpacked');
// butiksappar har ingen fil: ikonen hämtas via Windows skal
function shellIcon(file) {
  return new Promise((resolve) => {
    execFile(helperExe(), ['icon', file], { windowsHide: true, timeout: 8000, maxBuffer: 1e6 }, (err, out) => {
      const [w, h, data] = String(out || '').split(' ').map((x, i) => (i < 2 ? Number(x) : x));
      const px = Buffer.from(data || '', 'base64');
      resolve(!err && w > 8 && px.length === w * h * 4 ? nativeImage.createFromBitmap(px, { width: w, height: h }).toDataURL() : null);
    });
  });
}
async function iconFor(file) {
  if ((!win.isWin && !win.isMac) || !file) return null;
  if (iconCache.has(file)) return iconCache.get(file);
  if (win.isMac) {
    const p = win.iconFor(file, app).then((url) => {
      if (url) { iconCache.set(file, url); scheduleSaveIcons(); }
      else iconCache.delete(file);
      return url;
    });
    iconCache.set(file, p);
    return p;
  }
  if (file.startsWith('shell:')) {
    const p = shellIcon(file).then((url) => {
      if (url) { iconCache.set(file, url); scheduleSaveIcons(); }
      else iconCache.delete(file);
      return url;
    });
    iconCache.set(file, p);
    return p;
  }
  let target = file;
  if (/\.lnk$/i.test(file)) {
    const l = readLnk(file);
    const t = l && (/\.(ico|exe)$/i.test(l.icon || '') && !l.iconIndex ? l.icon : l.target);
    if (t && fs.existsSync(t)) target = t;
  }
  let url = null;
  try { url = (await nativeImage.createThumbnailFromPath(target, { width: 128, height: 128 })).toDataURL(); } catch { /* reserv nedan */ }
  if (!url) { try { url = (await app.getFileIcon(target, { size: 'large' })).toDataURL(); } catch { url = null; } }
  iconCache.set(file, url);
  if (url) scheduleSaveIcons();
  return url;
}

function defaultStart() {
  const wanted = ['utforskaren', 'file explorer', 'google chrome', 'microsoft edge', 'inställningar', 'settings', 'anteckningar', 'notepad', 'kalkylatorn', 'calculator', 'foton', 'photos', 'paint', 'word', 'excel', 'powerpoint', 'outlook', 'microsoft teams', 'spotify', 'microsoft store', 'kamera', 'klockan', 'skärmklippverktyget', 'discord'];
  const out = [];
  for (const name of wanted) {
    const a = apps.find((x) => lower(x.name) === name);
    if (a) out.push({ name: a.name, path: a.path, exe: a.exe });
  }
  for (const a of [...(config.pinned || []), ...apps]) {
    if (out.length >= 12) break;
    if (!out.some((x) => lower(x.name) === lower(a.name))) out.push({ name: a.name, path: a.path, exe: a.exe });
  }
  return out.slice(0, 21);
}
function recentFiles() {
  if (win.isMac) return win.recentFiles();
  if (!win.isWin) return ['Matteprov kapitel 3.docx', 'Planering v49.pdf', 'Betygsunderlag.xlsx', 'Klassfoto.jpg'].map((name, i) => ({ name, path: 'demo:' + name, time: Date.now() - i * 5400000 }));
  const dir = app.getPath('recent');
  let list = [];
  try { list = fs.readdirSync(dir).filter((n) => /\.lnk$/i.test(n)).flatMap((n) => { try { return [{ n, time: fs.statSync(path.join(dir, n)).mtimeMs }]; } catch { return []; } }); } catch { return []; }
  const out = [];
  for (const { n, time } of list.sort((a, b) => b.time - a.time)) {
    const target = readLnk(path.join(dir, n))?.target;
    // nätverkssökvägar hoppas över: de kan hänga sig när servern inte nås
    if (!target || target.startsWith('\\\\') || !/\.[a-z0-9]{1,5}$/i.test(target) || /\.(lnk|exe)$/i.test(target)) continue;
    try { if (!fs.statSync(target).isFile()) continue; } catch { continue; }
    out.push({ name: path.basename(target), path: target, time });
    if (out.length === 6) break;
  }
  return out;
}

async function launch(file) {
  if (!win.isWin && !win.isMac) return;
  win.allowForeground(0xFFFFFFFF); // annars kan det nya fönstret hamna bakom de andra
  if (file.startsWith('shell:')) { spawn('explorer.exe', [file], { detached: true, stdio: 'ignore' }).unref(); return; }
  const err = await shell.openPath(file);
  if (err) dialog.showErrorBox('Dockan', `Kunde inte öppna ${file}\n${err}`);
}

/* ---------- systemdata ---------- */
let lastCpu = os.cpus();
function systemStats() {
  const now = os.cpus();
  let idle = 0; let total = 0;
  now.forEach((c, i) => {
    const a = lastCpu[i]?.times || c.times;
    for (const k of Object.keys(c.times)) total += c.times[k] - a[k];
    idle += c.times.idle - a.idle;
  });
  lastCpu = now;
  return {
    cpu: total > 0 ? Math.round(100 * (1 - idle / total)) : 0,
    ram: Math.round(100 * (1 - os.freemem() / os.totalmem())),
    ramUsed: os.totalmem() - os.freemem(), ramTotal: os.totalmem(), uptime: os.uptime(), cores: now.length,
  };
}
let lastForeign = 0;
let lastFg = { hwnd: 0, title: 'Skrivbordet' };
let lastWindowsJson = '';
function pollWindows() {
  const fg = win.foreground();
  if (!fg.own && fg.hwnd) { lastForeign = fg.hwnd; lastFg = fg; }
  allowWinKey(!(config.hideOnFullscreen && !fg.own && fg.fullscreen));
  const payload = { list: win.listWindows(), active: lastForeign, title: lastFg.title, fullscreen: !fg.own && fg.fullscreen };
  const json = JSON.stringify(payload);
  if (json !== lastWindowsJson) {
    lastWindowsJson = json;
    broadcast('windows', payload);
  }
}

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
let weatherSeq = 0;
async function refreshWeather() {
  const seq = ++weatherSeq;
  try {
    const g = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=sv&name=${encodeURIComponent(config.city)}`);
    const place = g.results?.[0];
    if (!place) throw new Error(`Hittar ingen ort som heter ${config.city}`);
    const unit = config.units === 'F' ? '&temperature_unit=fahrenheit' : '';
    const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}`
      + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&wind_speed_unit=ms'
      + `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&forecast_days=5&timezone=auto${unit}`);
    if (seq !== weatherSeq) return;
    cache.weather = { city: place.name, current: w.current, daily: w.daily };
  } catch (e) {
    if (seq !== weatherSeq) return;
    cache.weather = cache.weather?.city && lower(cache.weather.city) === lower(config.city) ? cache.weather : { error: e.message };
  }
  broadcast('weather', cache.weather);
}

function parseCalendar(source, from, to) {
  const ICAL = require('ical.js');
  const root = new ICAL.Component(ICAL.parse(source));
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const all = root.getAllSubcomponents('vevent').map((c) => new ICAL.Event(c));
  const masters = new Map(all.filter((e) => !e.isRecurrenceException()).map((e) => [e.uid, e]));
  for (const e of all) if (e.isRecurrenceException()) masters.get(e.uid)?.relateException(e);
  const out = [];
  const push = (item, start, end) => {
    if (item.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    const s = start.toJSDate(); const e = end.toJSDate();
    if (e >= from && s <= to) out.push({ title: item.summary || '(utan titel)', start: s.getTime(), end: e.getTime(), allDay: start.isDate, place: item.location || '' });
  };
  for (const ev of all) {
    if (ev.isRecurrenceException()) { if (!masters.has(ev.uid)) push(ev, ev.startDate, ev.endDate); continue; }
    if (!ev.isRecurring()) { push(ev, ev.startDate, ev.endDate); continue; }
    const it = ev.iterator();
    for (let i = 0, t = it.next(); t && i < 5000; i++, t = it.next()) {
      if (t.toJSDate() > to) break;
      const d = ev.getOccurrenceDetails(t);
      push(d.item, d.startDate, d.endDate);
    }
  }
  return out;
}
let calSeq = 0;
async function refreshCalendars() {
  const seq = ++calSeq;
  if (!config.calendars.length) {
    if (cache.events.length || cache.calendarError) {
      cache.events = []; cache.calendarError = ''; cache.calendarAt = Date.now();
      broadcast('calendar', { events: [], error: '', at: cache.calendarAt });
    }
    return;
  }
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 4, 1);
  const events = []; const errors = [];
  for (const [i, c] of config.calendars.entries()) {
    try {
      const url = String(c.url || '').trim().replace(/^webcal:/i, 'https:');
      if (!/^https?:\/\//i.test(url)) throw new Error('adressen måste börja med https:// eller webcal://');
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      events.push(...parseCalendar(await r.text(), from, to));
    } catch (e) { errors.push(`${c.name || 'Kalender ' + (i + 1)}: ${e.message}`); }
  }
  if (seq !== calSeq) return;
  cache.events = events.sort((a, b) => a.start - b.start);
  cache.calendarError = errors.join(' · ');
  cache.calendarAt = Date.now();
  broadcast('calendar', { events: cache.events, error: cache.calendarError, at: cache.calendarAt });
}

let mediaProc = null;
let macMediaTimer = null;
function syncMedia() {
  const wanted = (win.isWin || win.isMac) && (config.widgets.some((w) => w.id === 'music' && w.on) || (config.menubar && config.menu.music));
  if (win.isMac) {
    if (!wanted) { clearInterval(macMediaTimer); macMediaTimer = null; return; }
    if (macMediaTimer) return;
    const pollMacMedia = async () => {
      const m = await win.nowPlaying();
      if (JSON.stringify(m) !== JSON.stringify(cache.media)) { cache.media = m; broadcast('media', cache.media); }
    };
    pollMacMedia();
    macMediaTimer = setInterval(pollMacMedia, 2000);
    return;
  }
  if (!wanted) { mediaProc?.kill(); mediaProc = null; return; }
  if (mediaProc) return;
  const script = path.join(__dirname, 'media.ps1').replace('app.asar', 'app.asar.unpacked');
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true });
  mediaProc = child;
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const l of lines) { try { cache.media = JSON.parse(l); broadcast('media', cache.media); } catch { /* ofullständig rad */ } }
  });
  child.on('error', () => {});
  child.on('exit', () => { if (mediaProc === child) mediaProc = null; });
}

/* ---------- meddelandefältet (ikonerna vid klockan) ---------- */
let trayProc = null; let trayRestarts = 0; let trayTimer = null; let lastTrayClick = 0;
const trayIcons = new Map();
const trayList = () => [...trayIcons.values()].filter((i) => !i.hidden && i.icon)
  .map(({ nr, key, tip, name, icon }) => ({ nr, key, tip, name, icon }));
function sendTray() {
  if (trayTimer) return;
  trayTimer = setTimeout(() => { trayTimer = null; broadcast('tray', trayList()); }, 120);
}
function trayMessage(msg) {
  if (msg.type === 'remove') { trayIcons.delete(msg.nr); sendTray(); return; }
  if (msg.type !== 'icon') return;
  const file = String(msg.exe).split('\\').pop();
  const name = apps.find((a) => a.exe && lower(a.exe) === lower(msg.exe))?.name || file.replace(/\.exe$/i, '') || 'Okänt program';
  let icon = trayIcons.get(msg.nr)?.icon || null;
  const pixels = Buffer.from(msg.pixels || '', 'base64');
  if (pixels.length === 32 * 32 * 4) icon = nativeImage.createFromBitmap(pixels, { width: 32, height: 32 }).toDataURL();
  trayIcons.set(msg.nr, { nr: msg.nr, pid: msg.pid, hidden: msg.hidden, tip: msg.tip || name, name, icon,
    key: msg.guid || `${lower(msg.exe)}|${msg.uid}` });
  sendTray();
}
function stopTray() {
  const child = trayProc;
  trayProc = null;
  if (child) { child.stdin.end(); setTimeout(() => child.kill(), 1500).unref(); }
  trayIcons.clear();
}
function syncTray() {
  if (!win.isWin) return;
  if (config.trayPlace === 'off') { if (trayProc) { stopTray(); sendTray(); } return; }
  if (trayProc || trayRestarts > 3) return;
  const exe = path.join(__dirname, 'bin', 'dockan-tray.exe').replace('app.asar', 'app.asar.unpacked');
  const child = spawn(exe, [], { windowsHide: true });
  trayProc = child;
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const l of lines) { try { trayMessage(JSON.parse(l)); } catch { /* trasig rad */ } }
  });
  child.stdin.on('error', () => {});
  const gone = () => {
    if (trayProc !== child) return;
    trayProc = null; trayIcons.clear(); sendTray();
    trayRestarts++;
    setTimeout(syncTray, 3000);
  };
  child.on('error', gone);
  child.on('exit', gone);
}
function trayClick({ nr, button }) {
  const item = trayIcons.get(nr);
  if (!item || !trayProc || !['left', 'right', 'double'].includes(button)) return;
  lastTrayClick = Date.now();
  win.allowForeground(item.pid);
  trayProc.stdin.write(`click ${nr} ${button}\n`);
}

/* ---------- hjälpprogrammet: Windows-tangenten och nätverkstrafik ---------- */
let helper = null; let helperArgs = ''; let helperFails = 0; let netLast = null; let winKeyAllowed = true; let shortcutOk = true;
const widgetOn = (id) => config.widgets.some((w) => w.id === id && w.on);
const wantsNet = () => widgetOn('net') || (widgetOn('system') && config.sysShow.net);
const wantsPing = () => widgetOn('internet') || (widgetOn('system') && config.sysShow.ping);
const wantsDisks = () => widgetOn('disk') || (widgetOn('system') && config.sysShow.disk);
const wantsSystem = () => widgetOn('system') || (config.menubar && config.menu.system);
function netSample(rx, tx, extra) {
  const now = Date.now();
  const dt = netLast ? (now - netLast.t) / 1000 : 0;
  const rate = (a, b) => (dt > 0 && a >= b ? (a - b) / dt : 0);
  const ip = (os.networkInterfaces()[extra.name] || Object.values(os.networkInterfaces()).flat()).find((i) => i && i.family === 'IPv4' && !i.internal)?.address || '';
  const sample = { down: rate(rx, netLast?.rx), up: rate(tx, netLast?.tx), rx, tx, ip, ...extra };
  netLast = { t: now, rx, tx };
  broadcast('net', sample);
}
function demoNet() {
  try {
    let rx = 0; let tx = 0;
    for (const line of fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2)) {
      const [name, rest] = line.split(':');
      if (!rest || name.trim() === 'lo') continue;
      const v = rest.trim().split(/\s+/).map(Number); rx += v[0]; tx += v[8];
    }
    netSample(rx, tx, { name: 'Testnät', kind: 'wifi', speed: 866e6 });
  } catch { /* inte Linux */ }
}
function helperLine(msg) {
  if (msg.type === 'win') toggleLauncher();
  else if (msg.type === 'net') netSample(msg.rx, msg.tx, { name: msg.name, kind: msg.kind, speed: msg.speed });
  else if (msg.type === 'win_event') pollWindows();
}
function stopHelper() {
  const child = helper;
  helper = null; helperArgs = '';
  if (child) { child.stdin.end(); setTimeout(() => child.kill(), 1500).unref(); }
}
function syncHelper() {
  if (!win.isWin) return;
  const args = [config.winKey && 'keys', wantsNet() && 'net', 'events'].filter(Boolean);
  if (args.join() === helperArgs && (helper || !args.length)) return;
  stopHelper(); netLast = null;
  if (!args.length || helperFails > 3) return;
  const child = spawn(helperExe(), ['run', ...args], { windowsHide: true });
  helper = child; helperArgs = args.join();
  let buf = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const l of lines) { try { helperLine(JSON.parse(l)); } catch (e) { if (!(e instanceof SyntaxError)) console.error(e); } }
  });
  child.stdin.on('error', () => {});
  const gone = () => { if (helper !== child) return; helper = null; helperArgs = ''; helperFails++; setTimeout(syncHelper, 3000); };
  child.on('error', gone);
  child.on('exit', gone);
  if (!winKeyAllowed) child.stdin.write('winkey 0\n');
}
function allowWinKey(on) {
  if (on === winKeyAllowed) return;
  winKeyAllowed = on;
  helper?.stdin.write(`winkey ${on ? 1 : 0}\n`);
}
function focusOverlay() {
  overlay.setFocusable(true); overlay.setSkipTaskbar(true);
  overlay.setAlwaysOnTop(true, win.isMac ? 'floating' : 'pop-up-menu');
  if (win.isMac) overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.focus();
}
function toggleLauncher() {
  if (!overlay || overlay.isDestroyed() || !winKeyAllowed) return;
  if (!overlay.isVisible()) overlay.showInactive();
  overlay.moveTop();
  focusOverlay();
  // släpper Windows inte fram oss direkt får vi be en gång till
  setTimeout(() => { if (win.isWin && !win.foreground().own) { win.activate(handleOf(overlay)); overlay.focus(); } }, 60);
  overlay.webContents.send('launcher');
}
function syncShortcut() {
  globalShortcut.unregisterAll();
  shortcutOk = !config.ctrlSpace || globalShortcut.register('Control+Space', toggleLauncher);
}

/* ---------- data till widgetarna ---------- */
function ping() {
  if (!wantsPing()) return;
  const start = Date.now(); let done = false;
  const socket = net.connect({ host: '1.1.1.1', port: 443 });
  const end = (ok) => { if (done) return; done = true; socket.destroy(); broadcast('online', { ok, ms: Date.now() - start }); };
  socket.setTimeout(3000, () => end(false));
  socket.on('connect', () => end(true));
  socket.on('error', () => end(false));
}
let diskBusy = false;
async function disks() {
  if (diskBusy || !wantsDisks()) return;
  diskBusy = true;
  const roots = win.isWin ? 'CDEFGHIJ'.split('').map((l) => l + ':\\') : ['/'];
  const out = [];
  for (const root of roots) {
    try { const s = await fs.promises.statfs(root); if (s.blocks) out.push({ name: root.replace('\\', ''), free: s.bavail * s.bsize, total: s.blocks * s.bsize }); } catch { /* ingen enhet */ }
  }
  diskBusy = false;
  broadcast('disks', out);
}
let clips = []; let clipLast = null; let clipSeq = -1;
let clipBusy = false;
async function pollClipboard() {
  if (!widgetOn('clipboard')) { clips = []; clipLast = null; clipSeq = -1; return; }
  if (clipBusy) return;
  if (win.isWin) {
    const seq = win.clipboardSeq();
    if (seq === clipSeq) return;
    clipSeq = seq;
  }
  clipBusy = true;
  try {
    const text = await clipboard.readText();
    // hoppa över lösenord som lösenordshanterare märker som känsliga
    if (text && text !== clipLast && !win.clipboardSecret()) {
      clipLast = text;
      clips = [text.slice(0, 5000), ...clips.filter((c) => c !== text.slice(0, 5000))].slice(0, 15);
      broadcast('clipboard', clips);
    }
  } catch { /* urklippet används av ett annat program just nu */ }
  clipBusy = false;
}
const cached = new Map();
async function cachedFetch(key, ms, load) {
  const hit = cached.get(key);
  if (hit && Date.now() - hit.t < ms) return hit.v;
  try { const v = await load(); cached.set(key, { t: Date.now(), v }); return v; }
  catch (e) { return { error: /fetch failed|timeout|aborted/i.test(e.message) ? 'Kunde inte hämta. Kontrollera internetanslutningen.' : e.message }; }
}
const unxml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m0, e) => (e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()])).trim();
const news = () => cachedFetch('news' + config.newsUrl, 10 * 60000, async () => {
  if (!/^https?:\/\//i.test(config.newsUrl)) throw new Error('Adressen måste börja med https://');
  const r = await fetch(config.newsUrl, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const xml = (await r.text()).slice(0, 2e6);
  const items = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].slice(0, 10).map(([block]) => ({
    title: unxml(block.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] || ''),
    url: unxml(block.match(/<link[^>]*>([\s\S]*?)<\/link>/)?.[1] || '') || block.match(/<link[^>]*href="([^"]+)"/)?.[1] || '',
  })).filter((i) => i.title);
  if (!items.length) throw new Error('Hittade inga rubriker på adressen');
  return { items };
});
const rates = () => cachedFetch('rates', 3600000, () => getJson('https://api.frankfurter.dev/v1/latest?base=SEK&symbols=EUR,USD,GBP,NOK,DKK'));
function power(action) {
  if (win.isMac) { win.power(action, dialog); return; }
  if (!win.isWin) return;
  if (action === 'lock') { win.lock(); return; }
  const run = (file, args) => execFile(file, args, { windowsHide: true }, (e) => { if (e) dialog.showErrorBox('Dockan', 'Windows kunde inte utföra åtgärden.\n' + e.message); });
  if (action === 'shutdown') run('shutdown.exe', ['/s', '/t', '0']);
  if (action === 'restart') run('shutdown.exe', ['/r', '/t', '0']);
  if (action === 'logoff') run('shutdown.exe', ['/l']);
  if (action === 'sleep') run('powershell.exe', ['-NoProfile', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend',$false,$false)"]);
}
const KEYS = win.isMac ? win.KEYS : { screenshot: [0x5B, 0x10, 0x53], emoji: [0x5B, 0xBE], desktop: [0x5B, 0x44], taskview: [0x5B, 0x09] };

function downloads() {
  const dir = app.getPath('downloads');
  try {
    return fs.readdirSync(dir).filter((n) => !n.startsWith('.') && n !== 'desktop.ini').flatMap((name) => {
      try { const p = path.join(dir, name); const s = fs.statSync(p); return [{ name, path: p, time: s.mtimeMs, size: s.size, dir: s.isDirectory() }]; }
      catch { return []; }
    }).sort((a, b) => b.time - a.time).slice(0, 8);
  } catch { return []; }
}

/* ---------- fönster ---------- */
const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false };
function harden(w) {
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
}
const handleOf = (w) => { const h = w.getNativeWindowHandle(); return h.length === 8 ? Number(h.readBigUInt64LE()) : h.readUInt32LE(); };
function pinOverlay() {
  if (!win.isWin || !overlay || overlay.isDestroyed()) return;
  const r = screen.dipToScreenRect(null, screen.getPrimaryDisplay().bounds);
  win.pin(handleOf(overlay), r.x, r.y, r.width, r.height - 1);
}
// Fönstret klipps till de delar som renderaren säger syns. Tomt betyder en enda pixel,
// eftersom en tom lista skulle ge tillbaka hela skärmen.
let shape = [{ x: 0, y: 0, width: 1, height: 1 }];
function applyShape() { if (overlay && !overlay.isDestroyed()) overlay.setShape(shape); }
function setShape(rects) {
  if (!Array.isArray(rects)) return;
  const ok = rects.slice(0, 12).filter((r) => r && ['x', 'y', 'width', 'height'].every((k) => Number.isInteger(r[k]) && r[k] >= 0 && r[k] < 20000) && r.width > 0 && r.height > 0);
  shape = ok.length ? ok.map(({ x, y, width, height }) => ({ x, y, width, height })) : [{ x: 0, y: 0, width: 1, height: 1 }];
  applyShape();
}
function fitOverlay() {
  const b = screen.getPrimaryDisplay().bounds;
  // en pixel kortare än skärmen, annars tror Windows att ett helskärmsprogram körs
  overlay.setBounds({ x: b.x, y: b.y, width: b.width, height: b.height - 1 });
  pinOverlay();
  applyShape();
}
function createOverlay() {
  const b = screen.getPrimaryDisplay().bounds;
  overlay = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height - 1, frame: false, transparent: true, resizable: false,
    movable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true,
    // verktygsfönster flyttas inte av Windows när arbetsytan ändras
    ...(win.isWin ? { type: 'toolbar' } : win.isMac ? { type: 'panel' } : {}),
    focusable: false, hasShadow: false, show: false, enableLargerThanScreen: true, webPreferences,
  });
  harden(overlay);
  overlay.setAlwaysOnTop(true, win.isMac ? 'floating' : 'pop-up-menu');
  if (win.isMac) overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  shape = [{ x: 0, y: 0, width: 1, height: 1 }];
  applyShape();
  overlay.loadFile(path.join(__dirname, 'ui', 'overlay.html'));
  overlay.once('ready-to-show', () => { fitOverlay(); overlay.showInactive(); });
  overlay.on('blur', () => overlay.webContents.send('blur'));
}
function openSettings(page) {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); settingsWin.webContents.send('page', page); return; }
  settingsWin = new BrowserWindow({
    width: 980, height: 680, minWidth: 760, minHeight: 500, title: 'Dockan – inställningar', autoHideMenuBar: true,
    backgroundColor: '#1d1d1f', icon: path.join(__dirname, 'icon.png'), webPreferences,
  });
  harden(settingsWin);
  settingsWin.removeMenu();
  settingsWin.loadFile(path.join(__dirname, 'ui', 'settings.html'), { hash: page || 'general' });
}

/* Dolda hjälpfönster håller reservationen av skärmyta */
function syncReservations() {
  if (!win.isWin) return;
  const display = screen.getPrimaryDisplay();
  const r = screen.dipToScreenRect(null, display.bounds);
  const f = display.scaleFactor;
  const helper = () => new BrowserWindow({ show: false, width: 1, height: 1, frame: false, skipTaskbar: true });
  const apply = (bar, on, edge, height) => {
    if (on) {
      const w = bar || helper();
      const px = Math.round(height * f);
      const rect = { left: r.x, right: r.x + r.width, top: edge === 'top' ? r.y : r.y + r.height - px, bottom: edge === 'top' ? r.y + px : r.y + r.height };
      win.reserve(handleOf(w), edge, rect);
      return w;
    }
    if (bar) { win.unreserve(handleOf(bar)); bar.destroy(); }
    return null;
  };
  topBar = apply(topBar, config.menubar && config.reserveMenubar, 'top', MENUBAR_H);
  bottomBar = apply(bottomBar, config.reserveDock && !config.autohide, 'bottom', config.iconSize + 28);
}
function releaseSystem() {
  for (const bar of [topBar, bottomBar]) {
    if (bar && !bar.isDestroyed()) {
      win.unreserve(handleOf(bar));
    }
  }
  win.setTaskbarHidden(false);
  mediaProc?.kill();
  clearInterval(macMediaTimer); macMediaTimer = null;
  stopTray();
  stopHelper();
  globalShortcut.unregisterAll();
}

let lastAutostart = null;
const escXml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Schemalagd aktivitet vid inloggning utan fördröjning (PT0S), eftersom Windows fördröjer Run-nyckeln
function syncAutostart(on) {
  if (win.isMac && app.isPackaged && on !== lastAutostart) {
    lastAutostart = on;
    app.setLoginItemSettings({ openAtLogin: on });
    return;
  }
  if (!win.isWin || !app.isPackaged || on === lastAutostart) return;
  lastAutostart = on;
  if (on) {
    const userId = process.env.USERDOMAIN ? `${process.env.USERDOMAIN}\\${os.userInfo().username}` : os.userInfo().username;
    const xmlPath = path.join(app.getPath('userData'), 'dockan-autostart.xml');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${escXml(userId)}</UserId><Delay>PT0S</Delay></LogonTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>${escXml(userId)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><Priority>4</Priority></Settings>
  <Actions Context="Author"><Exec><Command>${escXml(process.execPath)}</Command></Exec></Actions>
</Task>`;
    try {
      fs.mkdirSync(path.dirname(xmlPath), { recursive: true });
      fs.writeFileSync(xmlPath, xml, 'utf8');
      execFile('schtasks.exe', ['/Create', '/TN', 'Dockan', '/XML', xmlPath, '/F'], { windowsHide: true }, (err) => {
        try { fs.unlinkSync(xmlPath); } catch {}
        // rensa gamla Run-nyckeln vid migrering, eller använd som reserv om schtasks nekas
        app.setLoginItemSettings({ openAtLogin: !!err });
      });
    } catch {
      app.setLoginItemSettings({ openAtLogin: true });
    }
  } else {
    execFile('schtasks.exe', ['/Delete', '/TN', 'Dockan', '/F'], { windowsHide: true }, () => {});
    app.setLoginItemSettings({ openAtLogin: false });
  }
}

let reserveKey = '';
function applySystemSettings(force, deferServices = false) {
  const key = JSON.stringify([config.menubar, config.reserveMenubar, config.reserveDock, config.autohide, config.iconSize]);
  if (force || key !== reserveKey) { reserveKey = key; syncReservations(); }
  win.setTaskbarHidden(config.hideTaskbar);
  syncAutostart(config.autostart);
  syncHelper();
  if (!deferServices) {
    syncMedia();
    syncTray();
  }
}
function scheduleTimers() {
  timers.forEach(clearInterval);
  timers = [
    setInterval(pollWindows, 5000),
    setInterval(() => { if (config.hideTaskbar) win.setTaskbarHidden(true); }, 3000),
    setInterval(pinOverlay, 2500),
    setInterval(ping, 5000),
    setInterval(disks, 60000),
    setInterval(pollClipboard, 1200),
    ...(win.isWin ? [] : [setInterval(() => wantsNet() && demoNet(), 1000)]),
    setInterval(() => { if (wantsSystem()) broadcast('system', systemStats()); }, 2000),
    setInterval(refreshWeather, 15 * 60000),
    setInterval(refreshCalendars, Math.max(5, config.calendarRefresh) * 60000),
    setInterval(() => { if (widgetOn('trash')) broadcast('trash', win.recycleInfo()); }, 5000),
    // håll dockan överst även efter att andra fönster tagit platsen
    // inte direkt efter ett klick på en ikon vid klockan: då kan programmets meny vara öppen
    setInterval(() => { if (overlay?.isVisible() && Date.now() - lastTrayClick > 30000 && (!win.isWin || !win.foreground().own)) overlay.moveTop(); }, 10000),
  ];
}

function updateConfig(patch) {
  const before = config;
  config = sanitize({ ...config, ...patch });
  saveConfig();
  applySystemSettings();
  if (before.ctrlSpace !== config.ctrlSpace) syncShortcut();
  if (JSON.stringify([before.widgets, before.sysShow]) !== JSON.stringify([config.widgets, config.sysShow])) { ping(); disks(); }
  if (before.city !== config.city || before.units !== config.units) { cache.weather = null; refreshWeather(); }
  if (JSON.stringify(before.calendars) !== JSON.stringify(config.calendars)) refreshCalendars();
  if (before.calendarRefresh !== config.calendarRefresh) scheduleTimers();
  broadcast('config', config);
  return config;
}

/* ---------- IPC ---------- */
const handlers = {
  init: () => ({ config, apps, isWin: win.isWin, isMac: !!win.isMac, media: cache.media, weather: cache.weather, system: systemStats(), trash: win.recycleInfo(), tray: trayList(), user: os.userInfo().username, clips, shortcutOk,
    calendar: { events: cache.events, error: cache.calendarError, at: cache.calendarAt }, version: app.getVersion() }),
  setConfig: (patch) => updateConfig(patch),
  icon: (file) => iconFor(file),
  apps: async () => { await scanApps(); saveAppsCache(); return apps; },
  appInfo: ({ name, path: appPath, exe, hwnds } = {}) => {
    let targetExe = exe || '';
    if (!targetExe && appPath && /\.lnk$/i.test(appPath)) targetExe = readLnk(appPath)?.target || '';
    const winList = Array.isArray(hwnds) && hwnds.length ? win.listWindows().filter((w) => hwnds.includes(w.hwnd)) : [];
    if (!targetExe && winList.length) targetExe = winList[0].exe || '';
    const pids = [...new Set(winList.map((w) => w.pid).filter(Boolean))];
    const mem = win.isWin && pids.length ? win.processMemory(pids) : {};
    const totalMem = Object.values(mem).reduce((a, b) => a + b, 0);
    const version = win.isWin && targetExe ? win.fileVersion(targetExe) : null;
    const statTarget = targetExe || (appPath && !appPath.startsWith('shell:') && !appPath.startsWith('demo:') ? appPath : '');
    let stat = null;
    if (statTarget) {
      try { const s = fs.statSync(statTarget); if (s.isFile() || (win.isMac && statTarget.endsWith('.app'))) stat = { size: s.size, mtime: s.mtimeMs }; } catch {}
    }
    return {
      name: name || '', path: appPath || '', exe: targetExe, version, stat,
      windows: winList.map((w) => ({ hwnd: w.hwnd, pid: w.pid, title: w.title })), pids, mem, totalMem,
    };
  },
  showInFolder: (p) => { if (p && !String(p).startsWith('shell:') && !String(p).startsWith('demo:')) shell.showItemInFolder(p); },
  copyText: (t) => { if (typeof t === 'string') clipboard.writeText(t); },
  launch: (file) => launch(file),
  pickApp: async () => {
    const r = await dialog.showOpenDialog(settingsWin, {
      title: 'Välj program, genväg eller fil', properties: ['openFile', 'dontAddToRecent', 'noResolveAliases'],
      defaultPath: process.env.ProgramData ? path.join(process.env.ProgramData, 'Microsoft\\Windows\\Start Menu\\Programs') : undefined,
    });
    return r.canceled ? null : appFromPath(r.filePaths[0]);
  },
  window: ({ action, hwnd, hwnds }) => {
    if (action === 'toggle' && Array.isArray(hwnds) && hwnds.length) {
      // avgörs här med fönstret som verkligen har fokus just nu, inte det senast kända
      const fg = win.foreground();
      const current = hwnds.indexOf(fg.own ? lastForeign : fg.hwnd);
      if (current >= 0 && hwnds.length === 1 && !win.isMinimized(hwnds[0])) win.minimize(hwnds[0]);
      else win.activate(hwnds[(current + 1) % hwnds.length]);
    } else if (['activate', 'minimize', 'close'].includes(action)) win[action](hwnd);
    setTimeout(pollWindows, 150);
    setTimeout(pollWindows, 600);
  },
  media: (key) => win.mediaKey(key),
  recent: () => recentFiles(),
  openRecent: (p) => (recentFiles().some((f) => f.path === p) ? shell.openPath(p) : null),
  power: (action) => power(action),
  restore: () => { if (lastForeign) win.activate(lastForeign); },
  keys: (name) => {
    if (!KEYS[name]) return;
    if (lastForeign) win.activate(lastForeign);
    setTimeout(() => win.combo(KEYS[name]), 200);
  },
  openUrl: (url) => (/^https?:\/\//i.test(url) ? shell.openExternal(url) : null),
  news: () => news(),
  rates: () => rates(),
  clipCopy: async (i) => { if (clips[i] !== undefined) { clipLast = clips[i]; await clipboard.writeText(clips[i]); } },
  clipClear: () => { clips = []; broadcast('clipboard', clips); },
  refreshStats: () => { ping(); disks(); },
  trayClick: (arg) => trayClick(arg),
  quickSettings: () => win.quickSettings(),
  downloads,
  openDownload: (p) => { if (path.dirname(p) === app.getPath('downloads')) return shell.openPath(p); return null; },
  openFolder: (which) => {
    if (['downloads', 'documents', 'pictures', 'desktop', 'music', 'videos', 'home'].includes(which)) shell.openPath(app.getPath(which));
    else if (which === 'trash' && win.isWin) spawn('explorer.exe', ['shell:RecycleBinFolder'], { detached: true, stdio: 'ignore' }).unref();
    else if (which === 'trash' && win.isMac) win.openTrash();
  },
  emptyTrash: () => win.emptyRecycle(() => broadcast('trash', win.recycleInfo())),
  settings: (page) => openSettings(page),
  winSettings: (uri) => {
    if (win.isWin && /^ms-settings:[a-z-]*$/.test(uri)) shell.openExternal(uri);
    else if (win.isMac) win.openSystemSettings(uri);
  },
  lock: () => win.lock(),
  quit: () => app.quit(),
  refresh: (what) => (what === 'weather' ? refreshWeather() : refreshCalendars()),
  exportConfig: async () => {
    const r = await dialog.showSaveDialog(settingsWin, { defaultPath: 'dockan-installningar.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled) return false;
    fs.writeFileSync(r.filePath, JSON.stringify(config, null, 2)); return true;
  },
  importConfig: async () => {
    const r = await dialog.showOpenDialog(settingsWin, { filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    if (r.canceled) return false;
    try {
      const data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
      if (!data || !Array.isArray(data.widgets)) throw new Error('Filen innehåller inga Dockan-inställningar.');
      updateConfig(data);
      if (!config.pinned) updateConfig({ pinned: defaultPinned() });
      if (!config.startPins) updateConfig({ startPins: defaultStart() });
      return true;
    } catch (e) { dialog.showErrorBox('Dockan', 'Kunde inte läsa filen: ' + e.message); return false; }
  },
  resetConfig: () => {
    updateConfig({ ...structuredClone(DEFAULTS), pinned: defaultPinned() });
    return updateConfig({ startPins: defaultStart() });
  },
};

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => openSettings('general'));
  app.whenReady().then(async () => {
    if (win.isMac && app.dock) app.dock.hide();
    app.setAppUserModelId('se.dockan.app');
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'notifications'));
    loadConfig();
    loadAppsCache();
    loadIconsCache();
    for (const [name, fn] of Object.entries(handlers)) {
      ipcMain.handle(name, (e, arg) => (e.senderFrame.url.startsWith('file:') ? fn(arg) : null));
    }
    ipcMain.on('shape', (e, rects) => { if (e.sender === overlay?.webContents) setShape(rects); });
    ipcMain.on('focus', (e, on) => {
      if (!overlay) return;
      overlay.setFocusable(on); overlay.setSkipTaskbar(true);
      overlay.setAlwaysOnTop(true, win.isMac ? (on ? 'pop-up-menu' : 'floating') : 'pop-up-menu');
      if (win.isMac) overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      if (on) overlay.focus();
    });
    if (!config.pinned) { config.pinned = defaultPinned(); saveConfig(); }
    if (!config.startPins && apps.length) { config.startPins = defaultStart(); saveConfig(); }
    createOverlay();
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 32, height: 32 }));
    tray.setToolTip('Dockan');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Inställningar', click: () => openSettings('general') },
      { label: 'Visa/dölj dockan', click: () => (overlay.isVisible() ? overlay.hide() : overlay.showInactive()) },
      { type: 'separator' },
      { label: 'Avsluta Dockan', click: () => app.quit() },
    ]));
    tray.on('click', () => openSettings('general'));
    applySystemSettings(true, true);
    syncShortcut();
    scheduleTimers();
    // skjut upp tyngre bakgrundsjobb tills dockan redan syns på skärmen
    overlay.once('ready-to-show', () => {
      setTimeout(() => {
        syncMedia();
        syncTray();
        scanApps().then(() => {
          saveAppsCache();
          if (!config.startPins) { config.startPins = defaultStart(); saveConfig(); broadcast('config', config); }
          broadcast('apps', apps);
        });
        ping(); disks();
        refreshWeather(); refreshCalendars();
      }, 150);
    });
    for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) {
      screen.on(ev, (e, d, changed) => {
        if (changed && changed.length === 1 && changed[0] === 'workArea') { setTimeout(pinOverlay, 100); return; }
        fitOverlay(); syncReservations();
      });
    }
    if (process.env.DOCKAN_SHOT) require(process.env.DOCKAN_SHOT)({ app, overlay, openSettings, updateConfig, getSettings: () => settingsWin });
  });
  app.on('window-all-closed', () => {});
  app.on('will-quit', releaseSystem);
}
