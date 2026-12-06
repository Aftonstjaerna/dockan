'use strict';
const api = window.dockan;
const $ = (s, el = document) => el.querySelector(s);
const state = { config: null, apps: [], windows: [], active: 0, title: 'Skrivbordet', system: { cpu: 0, ram: 0 }, weather: null,
  calendar: { events: [] }, media: {}, trash: { items: 0 }, battery: null, tray: [] };
let popup = null;           // { id, anchor }
let calView = null;         // { year, month, selected }
const pomo = { left: 25 * 60, total: 25 * 60, running: false, brk: false, end: 0 };
const icons = new Map();

const save = async (patch) => { Object.assign(state.config, patch); await api.setConfig(patch); };
const base = (p) => String(p || '').toLowerCase();
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const sv = (d, o) => new Intl.DateTimeFormat('sv-SE', o).format(d);

/* ---------- programikoner ---------- */
function letterIcon(name) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `<span class="letter" style="background:linear-gradient(135deg,hsl(${h} 75% 58%),hsl(${(h + 50) % 360} 70% 42%))">${esc(name.charAt(0).toUpperCase())}</span>`;
}
function fillIcons(root) {
  root.querySelectorAll('[data-icon]').forEach(async (el) => {
    const file = el.dataset.icon;
    if (!icons.has(file)) icons.set(file, api.icon(file));
    const url = await icons.get(file);
    if (url) el.innerHTML = `<img src="${url}" alt="">`;
  });
}

/* ---------- dockan ---------- */
function dockApps() {
  const free = [...state.windows];
  const take = (fn) => { const hit = []; for (let i = free.length - 1; i >= 0; i--) if (fn(free[i])) hit.unshift(...free.splice(i, 1)); return hit; };
  const pinned = state.config.pinned.map((p, index) => ({
    ...p, index,
    windows: take((w) => {
      if (p.exe && /\\explorer\.exe$/i.test(p.exe)) return w.cls === 'CabinetWClass';
      if (p.exe) return base(w.exe) === base(p.exe);
      // butiksappar och genvägar utan mål matchas på fönstertiteln
      return w.cls === 'ApplicationFrameWindow' && w.title.toLowerCase().endsWith(p.name.toLowerCase());
    }),
  }));
  const groups = new Map();
  if (state.config.showRunning) {
    for (const w of free) {
      const store = w.cls === 'ApplicationFrameWindow';
      const explorer = w.cls === 'CabinetWClass';
      const key = store ? w.title : base(w.exe) || w.title;
      if (!groups.has(key)) {
        const known = state.apps.find((a) => (store ? a.name === w.title : a.exe && base(a.exe) === base(w.exe)));
        const file = w.exe.split(/[\\/]/).pop().replace(/\.exe$/i, '');
        groups.set(key, { name: explorer ? 'Utforskaren' : store ? w.title : known?.name || cap(file || w.title), path: store ? known?.path || '' : w.exe, exe: store ? '' : w.exe, windows: [] });
      }
      groups.get(key).windows.push(w);
    }
  }
  // fönsterlistan byter ordning varje gång fokus flyttas: ikonerna ska ändå ligga stilla
  for (const key of groups.keys()) if (!runOrder.has(key)) runOrder.set(key, runOrder.size);
  const running = [...groups].sort((a, b) => runOrder.get(a[0]) - runOrder.get(b[0])).map(([, g]) => g);
  return { pinned, running };
}
const runOrder = new Map();
let shownApps = [];
function appTile(a, i) {
  const cls = [a.windows.length ? 'running' : '', a.windows.some((w) => w.hwnd === state.active) ? 'active' : ''].join(' ');
  const icon = a.path.startsWith('shell:') || a.path.startsWith('demo:') || !a.path ? '' : ` data-icon="${esc(a.exe && a.path.endsWith('.exe') ? a.exe : a.path)}"`;
  return `<button class="tile app-tile ${cls}" data-app="${i}" data-tip="${esc(a.name)}"${a.index !== undefined ? ` data-pin="${a.index}"` : ''}><span class="tile-in"${icon} style="display:contents">${letterIcon(a.name)}</span></button>`;
}
const square = (id, cls, name, tip, extra = '') => `<button class="tile fill ${cls}" data-w="${id}" data-tip="${tip}">${icon(name)}${extra}</button>`;
/* ---------- ikonerna vid klockan ---------- */
const trayPlace = () => { const c = state.config; return c.trayPlace === 'off' ? null : c.trayPlace === 'menubar' && c.menubar ? 'menubar' : 'dock'; };
const trayButton = (t) => `<button class="tray-icon" data-tray="${t.nr}" data-tip="${esc(t.tip)}"><img src="${t.icon}" alt=""></button>`;
const quickButton = () => `<button class="tray-quick" data-quick data-tip="Nätverk, ljud och batteri">${icon('wifi')}${icon('volume-2')}</button>`;
function trayParts() {
  const hidden = new Set(state.config.trayHidden);
  const shown = state.tray.filter((t) => !hidden.has(t.key));
  const more = state.tray.length > shown.length ? `<button class="tray-more" data-w="tray" data-tip="Fler ikoner">${icon('chevron-up')}</button>` : '';
  return more + shown.map(trayButton).join('');
}

const widgetHtml = {
  tray: () => (trayPlace() === 'dock' ? `<div class="widget traybox"><div class="traygrid">${trayParts()}${quickButton()}</div></div>` : ''),
  launcher: () => square('launcher', 'g1', 'layout-grid', 'Appbibliotek'),
  apps: () => {
    const { pinned, running } = dockApps();
    shownApps = [...pinned, ...running];
    return pinned.map(appTile).join('') + (running.length ? '<span class="sep"></span>' + running.map((a, i) => appTile(a, pinned.length + i)).join('') + '<span class="sep"></span>' : '<span class="sep"></span>');
  },
  music: () => {
    const m = state.media;
    return `<div class="widget music" data-w="music" data-tip="Musik"><span class="art">${icon('music')}</span><span class="two"><b>${esc(m.title || 'Inget spelas')}</b><span>${esc(m.title ? m.artist : 'Starta lite musik')}</span></span><button class="round" data-media="play">${icon(m.playing ? 'pause' : 'play')}</button><button class="round" data-media="next">${icon('skip-forward')}</button></div>`;
  },
  calendar: () => {
    const d = new Date();
    const next = state.calendar.events.find((e) => e.end > Date.now());
    const sub = next ? `${next.allDay ? '' : sv(next.start, { hour: '2-digit', minute: '2-digit' }) + ' '}${next.title}` : state.config.calendars.length ? 'Inget inbokat' : 'Lägg till kalender';
    return `<div class="widget cal" data-w="calendar" data-tip="Kalender"><span class="date"><i>${sv(d, { month: 'short' }).replace('.', '')}</i><b>${d.getDate()}</b></span><span class="two"><b>${cap(sv(d, { weekday: 'long' }))}</b><span>${esc(sub)}</span></span></div>`;
  },
  weather: () => {
    const w = state.weather?.current;
    const [ic] = w ? weatherInfo(w.weather_code, w.is_day) : ['cloud'];
    return `<div class="widget weather g2" data-w="weather" data-tip="Väder i ${esc(state.weather?.city || state.config.city)}">${icon(ic)}<span>${w ? Math.round(w.temperature_2m) + '°' : '–'}</span></div>`;
  },
  pomodoro: () => `<div class="widget pomo" data-w="pomodoro" data-tip="${pomo.brk ? 'Paus' : 'Fokustimer'}"><span class="ring" style="--p:${100 * (1 - pomo.left / pomo.total)}%"><b>${mmss(pomo.left)}</b></span></div>`,
  tasks: () => { const n = state.config.tasks.filter((t) => !t.done).length; return square('tasks', 'g3', 'square-check-big', 'Att göra', n ? `<span class="badge">${n}</span>` : ''); },
  notes: () => square('notes', 'g5', 'notebook-pen', 'Anteckningar'),
  downloads: () => square('downloads', 'g4', 'download', 'Hämtade filer'),
  trash: () => `<button class="tile plain" data-w="trash" data-tip="Papperskorgen (${state.trash.items})">${icon('trash-2')}${state.trash.items ? `<span class="badge">${state.trash.items > 99 ? '99+' : state.trash.items}</span>` : ''}</button>`,
};
let dockSig = '';
function renderDock(force) {
  // varje widget har en egen behållare så att bara det som ändrats ritas om
  const dock = $('#dock');
  const on = state.config.widgets.filter((w) => w.on);
  const sig = on.map((w) => w.id).join();
  if (force || sig !== dockSig) {
    dockSig = sig;
    dock.innerHTML = '<div id="dockbg" class="glass"></div>' + on.map((w) => `<div data-slot="${w.id}" style="display:contents"></div>`).join('');
  }
  for (const w of on) renderSlot(w.id, force);
  fitDock();
}
const slotCache = new Map();
function renderSlot(id, force) {
  const el = $(`[data-slot="${id}"]`);
  if (!el) return;
  // byts rutan ut medan musknappen är nere går klicket förlorat
  if (press && !force && el.childElementCount) { press.later.add(id); return; }
  const html = widgetHtml[id]();
  if (!force && el.childElementCount && slotCache.get(id) === html) return;
  slotCache.set(id, html);
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  const next = tpl.content.firstElementChild; const cur = el.firstElementChild;
  if (!force && id !== 'apps' && id !== 'tray' && el.childElementCount === 1 && tpl.content.childElementCount === 1 && cur.tagName === next.tagName) {
    // behåll själva rutan, så att ett klick inte försvinner när siffrorna uppdateras
    for (const a of next.attributes) if (cur.getAttribute(a.name) !== a.value) cur.setAttribute(a.name, a.value);
    cur.innerHTML = next.innerHTML;
  } else el.innerHTML = html;
  if (id === 'apps') fillIcons(el);
  if (id === 'apps' || id === 'tray') fitDock(); else paintDock(0);
}
function fitDock() {
  const dock = $('#dock');
  dock.style.zoom = 1;
  const need = dock.offsetWidth + 16;
  if (need > innerWidth) dock.style.zoom = innerWidth / need;
  paintDock(0);
}

/* ---------- förstoringen ----------
   Ritas en gång per bildruta och ändrar bara transform, så layouten räknas aldrig om under rörelsen.
   Storlekarna glider mjukt mot sina mål. */
const mag = { x: null, raf: 0, last: 0, scales: new Map() };
const keyOf = (el) => (el.dataset.app !== undefined ? 'a' + shownApps[el.dataset.app]?.name : 'w' + (el.dataset.w || el.dataset.mag));
function paintDock(dt) {
  const dock = $('#dock'); const c = state.config;
  if (!c) return false;
  const items = [...dock.querySelectorAll('.tile, .sep, .widget')];
  const zoom = Number(dock.style.zoom) || 1;
  const x = mag.x === null || !c.magnify ? null : (mag.x - dock.getBoundingClientRect().left) / zoom;
  const range = c.iconSize * 2.6;
  const ease = 1 - Math.exp(-dt / 45);
  let moving = false; let total = 0;
  const frame = items.map((el) => {
    let s = 1; let extra = 0;
    if (el.classList.contains('tile')) {
      const width = el.offsetWidth;
      let target = 1;
      if (x !== null) {
        const d = Math.abs(el.offsetLeft + width / 2 - x);
        if (d < range) target = 1 + (c.magnifyScale - 1) * Math.cos((d / range) * Math.PI / 2) ** 2;
      }
      const key = keyOf(el);
      s = mag.scales.get(key) ?? 1;
      s += (target - s) * ease;
      if (Math.abs(target - s) < 0.002) s = target; else moving = true;
      mag.scales.set(key, s);
      extra = (s - 1) * width;
      total += extra;
    }
    return { el, s, extra };
  });
  let before = 0;
  for (const { el, s, extra } of frame) {
    const shift = before + extra / 2 - total / 2;
    before += extra;
    el.style.transform = Math.abs(shift) > 0.01 || s !== 1 ? `translate3d(${shift}px,0,0) scale(${s})` : '';
  }
  const bg = $('#dockbg');
  if (bg) bg.style.left = bg.style.right = `${-total / 2}px`;
  return moving;
}
function animate(now) {
  const dt = Math.min(48, now - mag.last);
  mag.last = now;
  const moving = paintDock(dt);
  placeTip();
  mag.raf = moving ? requestAnimationFrame(animate) : 0;
}
function magnify(x) {
  mag.x = x;
  if (!mag.raf) { mag.last = performance.now() - 16; mag.raf = requestAnimationFrame(animate); }
}
// förstoringen fortsätter även när pekaren är ovanför dockan, där de stora ikonerna sticker upp
function inMagnifyZone(e) {
  if (e.target.closest?.('#dock')) return true;
  if (mag.x === null) return false;
  const r = $('#dockbg')?.getBoundingClientRect();
  const lift = state.config.iconSize * (state.config.magnifyScale - 1) + 4;
  return !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - lift && e.clientY <= r.bottom + 10;
}

let tipFor = null;
function placeTip() {
  const tip = $('#tip');
  if (!tipFor || !tipFor.isConnected || popup) { tip.hidden = true; return; }
  if (tip.textContent !== tipFor.dataset.tip) tip.textContent = tipFor.dataset.tip;
  tip.hidden = false;
  const r = tipFor.getBoundingClientRect();
  tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
  tip.style.top = (tipFor.closest('#menubar') ? 34 : r.top - 34) + 'px';
}

/* ---------- menyraden ---------- */
function renderMenubar() {
  const c = state.config; const m = c.menu; const el = $('#menubar');
  el.hidden = !c.menubar;
  const w = state.weather?.current;
  const b = state.battery;
  if (!el.firstElementChild) el.innerHTML = '<div id="mb-left"></div><span class="grow"></span><div id="mb-tray"></div><div id="mb-right"></div>';
  const put = (sel, html) => { const part = $(sel); if (slotCache.get(sel) !== html || !part.childNodes.length) { slotCache.set(sel, html); part.innerHTML = html; } };
  put('#mb-left', `<button data-w="launcher" data-tip="Appbibliotek">${icon('sparkles')}</button><span class="title">${esc(state.title || 'Skrivbordet')}</span>`);
  put('#mb-tray', trayPlace() === 'menubar' ? trayParts() + quickButton() : '');
  put('#mb-right', `
    ${m.music ? `<button data-w="music">${icon('music')}${state.media.playing ? `<span style="max-width:180px;overflow:hidden;text-overflow:ellipsis">${esc(state.media.title)}</span>` : ''}</button>` : ''}
    ${m.system ? `<button data-w="system">${icon('activity')}${state.system.cpu} %<span class="dim">RAM</span>${state.system.ram} %</button>` : ''}
    ${m.battery && b ? `<button data-set="ms-settings:batterysaver">${icon(b.charging ? 'battery-charging' : 'battery-medium')}${Math.round(b.level * 100)} %</button>` : ''}
    ${m.weather && w ? `<button data-w="weather">${icon(weatherInfo(w.weather_code, w.is_day)[0])}${Math.round(w.temperature_2m)}°</button>` : ''}
    ${m.mode ? `<button data-mode data-tip="Ljust eller mörkt">${icon(c.mode === 'dark' ? 'moon' : 'sun')}</button>` : ''}
    ${m.control ? `<button data-w="control" data-tip="Kontrollcenter">${icon('sliders-horizontal')}</button>` : ''}
    ${m.clock ? `<button data-w="calendar"><span class="dim">${cap(sv(new Date(), { weekday: 'short', day: 'numeric', month: 'short' }))}</span><b>${sv(new Date(), { hour: '2-digit', minute: '2-digit' })}</b></button>` : ''}`);
}

/* ---------- popup-rutor ---------- */
const eventRow = (e) => `<div class="row"><span style="width:4px;height:28px;border-radius:2px;background:var(--accent)"></span><span class="main"><div>${esc(e.title)}</div><div class="muted">${e.allDay ? 'Hela dagen' : `${sv(e.start, { hour: '2-digit', minute: '2-digit' })}–${sv(e.end, { hour: '2-digit', minute: '2-digit' })}`}${e.place ? ' · ' + esc(e.place) : ''}</div></span></div>`;
// extra beteende per widget (fylls på av widgets.js och launcher.js)
const EXT = {};
const EXT_OPEN = {};
const popups = {
  tray: () => `<h2><span>Fler ikoner</span></h2><div class="traymore">${state.tray.filter((t) => state.config.trayHidden.includes(t.key)).map(trayButton).join('')}</div><div class="actions"><button class="pill" data-settings="tray">${icon('settings')}Välj ikoner</button></div>`,
  calendar: () => {
    const { year, month, selected } = calView;
    const first = new Date(year, month, 1);
    const days = new Date(year, month + 1, 0).getDate();
    const onDay = (d) => state.calendar.events.filter((e) => e.start < new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) && e.end > d);
    let cells = ['M', 'T', 'O', 'T', 'F', 'L', 'S'].map((d) => `<i>${d}</i>`).join('') + '<span></span>'.repeat((first.getDay() + 6) % 7);
    for (let n = 1; n <= days; n++) {
      const d = new Date(year, month, n);
      const cls = [d.toDateString() === new Date().toDateString() ? 'today' : '', d.getTime() === selected ? 'sel' : '', onDay(d).length ? 'has' : ''].join(' ');
      cells += `<button class="${cls}" data-day="${d.getTime()}">${n}</button>`;
    }
    const sel = new Date(selected); const list = onDay(sel);
    return `<h2><span>${cap(sv(first, { month: 'long', year: 'numeric' }))}</span><button class="round" data-month="-1">${icon('chevron-left')}</button><button class="pill" data-month="0">Idag</button><button class="round" data-month="1">${icon('chevron-right')}</button></h2>
      <div class="month">${cells}</div><p style="margin:12px 0 4px"><b>${cap(sv(sel, { weekday: 'long', day: 'numeric', month: 'long' }))}</b></p>
      ${list.length ? list.map(eventRow).join('') : '<p class="muted">Inget inbokat</p>'}${state.calendar.error ? `<p class="muted">⚠ ${esc(state.calendar.error)}</p>` : ''}
      <div class="actions"><button class="pill" data-settings="calendar">${icon('calendar-days')}Anslut Google / Outlook / iCloud</button></div>`;
  },
  weather: () => {
    const w = state.weather;
    if (!w?.current) return `<h2><span>Väder</span></h2><p class="muted">${esc(w?.error || 'Hämtar väder …')}</p><div class="actions"><button class="pill" data-refresh="weather">Försök igen</button><button class="pill" data-settings="calendar">Byt ort</button></div>`;
    const [ic, label] = weatherInfo(w.current.weather_code, w.current.is_day);
    return `<h2><span>${esc(w.city)}</span>${icon(ic)}</h2><div class="big">${Math.round(w.current.temperature_2m)}°</div>
      <p class="center muted">${label} · känns som ${Math.round(w.current.apparent_temperature)}° · vind ${Math.round(w.current.wind_speed_10m)} m/s</p>
      <div class="days">${w.daily.time.map((t, i) => `<div>${i ? cap(sv(new Date(t + 'T12:00'), { weekday: 'short' })) : 'Idag'}${icon(weatherInfo(w.daily.weather_code[i])[0])}<b>${Math.round(w.daily.temperature_2m_max[i])}°</b><span class="muted">${Math.round(w.daily.temperature_2m_min[i])}°</span></div>`).join('')}</div>
      <p class="center muted" style="margin-top:8px">Väderdata från Open-Meteo</p>`;
  },
  music: () => {
    const m = state.media;
    return `<h2><span>Musik</span></h2><p class="center"><b>${esc(m.title || 'Inget spelas')}</b></p><p class="center muted">${esc(m.artist || '')}</p>
      <div class="actions"><button class="round" data-media="prev">${icon('skip-back')}</button><button class="round" data-media="play">${icon(m.playing ? 'pause' : 'play')}</button><button class="round" data-media="next">${icon('skip-forward')}</button></div>
      <div class="actions"><button class="pill" data-set="ms-settings:sound">${icon('volume-2')}Ljudinställningar</button></div>`;
  },
  pomodoro: () => `<h2><span>${pomo.brk ? 'Paus' : 'Fokuspass'}</span></h2><div class="big">${mmss(pomo.left)}</div>
    <div class="actions"><button class="pill primary" data-pomo="toggle">${icon(pomo.running ? 'pause' : 'play')}${pomo.running ? 'Pausa' : 'Starta'}</button><button class="pill" data-pomo="reset">${icon('rotate-ccw')}Nollställ</button></div>
    <div class="actions">${[5, 15, 25, 45].map((n) => `<button class="pill" data-pomo="${n}">${n} min</button>`).join('')}</div>`,
  tasks: () => `<h2><span>Att göra</span></h2><input class="field" id="newtask" placeholder="Ny uppgift + Enter" maxlength="200">
    <div style="margin-top:8px">${state.config.tasks.map((t, i) => `<label class="row"><input type="checkbox" class="check" data-task="${i}" ${t.done ? 'checked' : ''}><span class="main"><div class="${t.done ? 'done' : ''}">${esc(t.text)}</div></span><button class="round" data-del="${i}">${icon('x')}</button></label>`).join('') || '<p class="muted">Listan är tom.</p>'}</div>
    ${state.config.tasks.some((t) => t.done) ? '<div class="actions"><button class="pill" data-clear>Rensa klara</button></div>' : ''}`,
  notes: () => `<h2><span>Anteckningar</span></h2><textarea class="field" id="notes" placeholder="Skriv något …">${esc(state.config.notes)}</textarea>`,
  downloads: () => `<h2><span>Hämtade filer</span></h2><div id="files"><p class="muted">Läser …</p></div><div class="actions"><button class="pill" data-folder="downloads">${icon('folder')}Öppna mappen</button></div>`,
  trash: () => `<h2><span>Papperskorgen</span></h2><p class="muted">${state.trash.items ? `${state.trash.items} objekt · ${fmtSize(state.trash.size)}` : 'Tom'}</p><div class="actions"><button class="pill" data-folder="trash">Öppna</button>${state.trash.items ? '<button class="pill primary" data-empty>Töm …</button>' : ''}</div>`,
  control: () => {
    const c = state.config;
    const t = (k, label, ic) => `<button class="${c[k] ? 'on' : ''}" data-toggle="${k}">${icon(ic)}${label}</button>`;
    return `<h2><span>Kontrollcenter</span></h2><div class="toggles">${t('autohide', 'Göm dockan', 'panel-bottom')}${t('magnify', 'Förstoring', 'search')}${t('hideTaskbar', 'Dölj aktivitetsfältet', 'monitor')}${t('menubar', 'Menyrad', 'panel-top')}
      <button data-set="ms-settings:network">${icon('wifi')}Nätverk</button><button data-set="ms-settings:bluetooth">${icon('bluetooth')}Bluetooth</button><button data-set="ms-settings:sound">${icon('volume-2')}Ljud</button><button data-lock>${icon('lock')}Lås datorn</button></div>
      <div class="actions"><button class="pill" data-settings="general">${icon('settings')}Inställningar</button><button class="pill" data-quit>${icon('power')}Avsluta</button></div>`;
  },
};
const needsKeyboard = ['launcher', 'tasks', 'notes', 'calculator', 'countdown', 'picker'];
async function renderPopup() {
  if (!popup) return;
  const el = $('#popup');
  el.innerHTML = popups[popup.id]();
  el.classList.toggle('start', popup.id === 'launcher');
  if (popup.id === 'launcher') renderStart();
  EXT[popup.id]?.shown?.();
  if (popup.id === 'downloads') {
    const list = await api.downloads();
    if (popup?.id !== 'downloads') return;
    $('#files').innerHTML = list.map((f, i) => `<button class="row" data-file="${i}">${icon(f.dir ? 'folder' : 'file')}<span class="main"><div>${esc(f.name)}</div><div class="muted">${sv(f.time, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${f.dir ? '' : ' · ' + fmtSize(f.size)}</div></span></button>`).join('') || '<p class="muted">Mappen är tom.</p>';
    popup.files = list;
  }
  placePopup();
}
function placePopup() {
  const el = $('#popup');
  if (popup.id === 'launcher') popup.x = innerWidth / 2;
  const { x, top } = popup;
  el.style.left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, x - el.offsetWidth / 2)) + 'px';
  el.style.top = top ? '34px' : 'auto';
  el.style.bottom = top ? 'auto' : state.config.iconSize + 36 + 'px';
}
async function openPopup(id, anchor) {
  if (popup?.id === id) { closePopup(); return; }
  EXT_OPEN[id]?.();
  EXT[id]?.open?.();
  const r = anchor.getBoundingClientRect();
  popup = { id, x: id === 'launcher' ? innerWidth / 2 : r.left + r.width / 2, top: !!anchor.closest('#menubar') };
  if (id === 'calendar') { const n = new Date(); calView = { year: n.getFullYear(), month: n.getMonth(), selected: new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() }; }
  $('#popup').hidden = false; $('#tip').hidden = true;
  $('#dockwrap').classList.add('show');
  magnify(null);
  sendShape();
  api.focus(id !== 'tray');
  await renderPopup();
  if (needsKeyboard.includes(id)) setTimeout(() => $('#search, #newtask, #notes, #popup [data-focus]')?.focus(), 80);
}
function closePopup() {
  if (!popup) return;
  popup = null;
  $('#popup').hidden = true; $('#popup').innerHTML = '';
  $('#dockwrap').classList.remove('show');
  api.focus(false);
  sendShape();
}
// rita om öppen ruta när data ändras, men aldrig medan man skriver i den
const refreshPopup = (...ids) => {
  if (!popup || !ids.includes(popup.id) || ['launcher', 'notes'].includes(popup.id)) return;
  if (document.activeElement?.matches('#popup input[type=text], #popup input[type=date], #popup textarea')) return;
  renderPopup();
};

/* ---------- fokustimer ---------- */
function setPomo(min, brk = false) { Object.assign(pomo, { left: min * 60, total: min * 60, running: false, brk }); renderSlot('pomodoro'); refreshPopup('pomodoro'); }
function tickPomo() {
  if (!pomo.running) return;
  pomo.left = Math.max(0, Math.round((pomo.end - Date.now()) / 1000));
  if (pomo.left === 0) {
    const wasBreak = pomo.brk;
    new Notification(wasBreak ? 'Pausen är slut' : 'Fokuspasset är klart', { body: wasBreak ? 'Dags att sätta igång igen.' : `Ta ${state.config.breakMin} minuters paus.` });
    setPomo(wasBreak ? state.config.focusMin : state.config.breakMin, !wasBreak);
    return;
  }
  renderSlot('pomodoro'); refreshPopup('pomodoro');
}

/* ---------- händelser ---------- */
async function runApp(a) {
  const own = a.windows || [];
  if (!own.length) { api.launch(a.path); return; }
  const hwnds = own.map((w) => w.hwnd);
  // miniatyrerna behövs för animationen; hämtas bara om de inte nyss hämtats (hovring)
  if (!hwnds.some((h) => snapCache[h] && Date.now() - snapAt[h] < 4000)) await fetchSnaps(hwnds);
  const res = await api.window({ action: 'toggle', hwnds });
  if (res) flyEffect(res, shownApps.indexOf(a));
}
document.addEventListener('click', (e) => {
  // en knapp i en popup kan ritas om innan klicket når hit
  if (!e.target.isConnected) return;
  const t = (sel) => e.target.closest(sel);
  let el;
  if ((el = t('[data-tray]'))) {
    api.trayClick({ nr: Number(el.dataset.tray), button: e.detail === 2 ? 'double' : 'left' });
    $('#tip').hidden = true; tipFor = null; closePopup(); return;
  }
  if (t('[data-quick]')) { closePopup(); api.quickSettings(); return; }
  if ((el = t('[data-keys]'))) { closePopup(); api.keys(el.dataset.keys); return; }
  if ((el = t('[data-media]'))) { api.media(el.dataset.media); return; }
  if ((el = t('[data-app]'))) {
    const a = shownApps[el.dataset.app];
    if (!a) return;
    if (!a.windows?.length) { const tile = el; tile.classList.add('launching'); setTimeout(() => tile.classList.remove('launching'), 1600); }
    closePopup(); runApp(a); return;
  }
  if ((el = t('[data-w]'))) { openPopup(el.dataset.w, el); return; }
  if ((el = t('[data-set]'))) { api.winSettings(el.dataset.set); closePopup(); return; }
  if (t('[data-mode]')) {
    const c = state.config;
    const back = THEMES[c.prevTheme]?.mode === 'dark' ? c.prevTheme : 'glas';
    save(c.mode === 'dark' ? { ...themePatch('ljus'), prevTheme: c.theme } : themePatch(back)).then(applyAll);
    return;
  }
  if (t('#popup')) { popupClick(t); return; }
  closePopup();
});
function popupClick(t) {
  let el;
  const c = state.config;
  if (popup.id === 'launcher' && startClick(t)) return;
  if ((el = t('[data-act]'))) { EXT[popup.id]?.click?.(el); return; }
  if ((el = t('[data-month]'))) {
    const step = Number(el.dataset.month); const n = new Date();
    const d = step ? new Date(calView.year, calView.month + step, 1) : n;
    calView = { year: d.getFullYear(), month: d.getMonth(), selected: new Date(d.getFullYear(), d.getMonth(), step ? 1 : n.getDate()).getTime() };
    renderPopup();
  } else if ((el = t('[data-day]'))) { calView.selected = Number(el.dataset.day); renderPopup(); }
  else if ((el = t('[data-settings]'))) { api.settings(el.dataset.settings); closePopup(); }
  else if ((el = t('[data-refresh]'))) api.refresh(el.dataset.refresh);
  else if ((el = t('[data-pomo]'))) {
    const a = el.dataset.pomo;
    if (a === 'toggle') { pomo.running = !pomo.running; pomo.end = Date.now() + pomo.left * 1000; renderSlot('pomodoro'); renderPopup(); }
    else setPomo(a === 'reset' ? c.focusMin : Number(a));
  } else if ((el = t('[data-del]'))) save({ tasks: c.tasks.filter((x, i) => i !== Number(el.dataset.del)) }).then(() => { renderPopup(); renderSlot('tasks'); });
  else if (t('[data-clear]')) save({ tasks: c.tasks.filter((x) => !x.done) }).then(() => { renderPopup(); renderSlot('tasks'); });
  else if ((el = t('[data-file]'))) { api.openDownload(popup.files[el.dataset.file].path); closePopup(); }
  else if ((el = t('[data-folder]'))) { api.openFolder(el.dataset.folder); closePopup(); }
  else if (t('[data-empty]')) { api.emptyTrash(); closePopup(); }
  else if ((el = t('[data-toggle]'))) save({ [el.dataset.toggle]: !c[el.dataset.toggle] }).then(applyAll);
  else if (t('[data-lock]')) { closePopup(); api.lock(); }
  else if (t('[data-quit]')) api.quit();
}
document.addEventListener('change', (e) => {
  const i = e.target.dataset.task;
  if (i === undefined) return;
  const tasks = state.config.tasks.map((x, n) => (n === Number(i) ? { ...x, done: e.target.checked } : x));
  save({ tasks }).then(() => { renderPopup(); renderSlot('tasks'); });
});
let noteTimer;
document.addEventListener('input', (e) => {
  if (e.target.id === 'search') renderStartBody();
  if (e.target.id === 'notes') { const v = e.target.value; state.config.notes = v; clearTimeout(noteTimer); noteTimer = setTimeout(() => save({ notes: v }), 300); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (closeMenu()) return; closePopup(); api.restore(); return; }
  if (popup?.id === 'launcher' && startKey(e)) return;
  if (popup && EXT[popup.id]?.key?.(e)) return;
  if (e.target.id === 'newtask' && e.key === 'Enter' && e.target.value.trim()) {
    save({ tasks: [...state.config.tasks, { text: e.target.value.trim(), done: false }] }).then(async () => { await renderPopup(); renderSlot('tasks'); $('#newtask')?.focus(); });
  }
});
// högerklick: stäng fönster, fäst eller ta bort
document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (popup?.id === 'launcher' && e.target.closest('#popup')) { startMenu(e); return; }
  const trayEl = e.target.closest('[data-tray]');
  if (trayEl) { api.trayClick({ nr: Number(trayEl.dataset.tray), button: 'right' }); tipFor = null; $('#tip').hidden = true; closePopup(); return; }
  const el = e.target.closest('[data-app]');
  if (!el) { if (e.target.closest('#dock, #menubar')) api.settings('dock'); return; }
  const a = shownApps[el.dataset.app];
  const r = el.getBoundingClientRect();
  popups.appmenu = () => (popup?.info ? appInfo(a) : `<h2><span>${esc(a.name)}</span></h2>
    ${a.windows.map((w, i) => `<button class="row" data-menu="focus" data-i="${i}">${icon('monitor')}<span class="main"><div>${esc(w.title)}</div></span></button>`).join('')}
    ${a.path ? `<button class="row" data-menu="open">${icon('plus')}Öppna nytt</button>` : ''}
    ${a.index !== undefined ? `<button class="row" data-menu="unpin">${icon('pin')}Ta bort från dockan</button>` : a.path ? `<button class="row" data-menu="pin">${icon('pin')}Fäst i dockan</button>` : ''}
    ${a.windows.length ? `<button class="row" data-menu="close">${icon('x')}Stäng ${a.windows.length > 1 ? 'alla fönster' : 'fönstret'}</button>` : ''}
    <button class="row" data-menu="info">${icon('info')}Information</button>`);
  popup = { id: 'appmenu', x: r.left + r.width / 2, top: false, app: a, info: false };
  $('#popup').hidden = false; $('#tip').hidden = true; $('#dockwrap').classList.add('show');
  magnify(null); api.focus(true); renderPopup();
});
// Informationsvyn för en ikon: sökväg, program, fönster och vad som händer när den startas
function appInfo(a) {
  const rows = [
    ['Program', a.name],
    ['Sökväg', a.path || (a.windows[0]?.exe) || 'okänd'],
    ['Fönster', a.windows.length ? a.windows.length + ' öppna' : 'inga öppna'],
    ['Plats', a.index !== undefined ? 'fäst i dockan' : a.path ? 'inte fäst' : 'bara öppen just nu'],
  ];
  return `<h2><span>${esc(a.name)}</span></h2>
    <dl class="info">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${a.path ? `<button class="row" data-menu="reveal">${icon('folder-open')}Visa i mappen</button>` : ''}
    <button class="row" data-menu="back">${icon('arrow-left')}Tillbaka</button>`;
}
$('#popup').addEventListener('click', (e) => {
  const el = e.target.closest('[data-menu]');
  if (!el) return;
  e.stopPropagation();
  const a = popup.app; const act = el.dataset.menu;
  if (act === 'info') { popup.info = true; renderPopup(); return; }
  if (act === 'back') { popup.info = false; renderPopup(); return; }
  if (act === 'reveal') { api.reveal(a.path); closePopup(); return; }
  if (act === 'focus') api.window({ action: 'activate', hwnd: a.windows[el.dataset.i].hwnd });
  if (act === 'open') api.launch(a.path);
  if (act === 'close') a.windows.forEach((w) => api.window({ action: 'close', hwnd: w.hwnd }));
  if (act === 'pin') save({ pinned: [...state.config.pinned, { name: a.name, path: a.path, exe: a.exe }] }).then(() => renderSlot('apps'));
  if (act === 'unpin') save({ pinned: state.config.pinned.filter((x, i) => i !== a.index) }).then(() => renderSlot('apps'));
  closePopup();
});
/* Dra för att byta plats på fästa program. Webbläsarens egen drag-och-släpp används inte: den
   börjar redan efter några få pixlar, och då blir ett vanligt klick med lite darr ingenting alls. */
const DRAG_START = 18;
let press = null; let swallowClick = false;
const pinUnder = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('#dock [data-pin]');
const unmark = () => document.querySelectorAll('.dragover').forEach((x) => x.classList.remove('dragover'));
function endPress() {
  const later = press?.later || [];
  press = null; unmark(); document.body.classList.remove('dragging');
  for (const id of later) renderSlot(id);
}
document.addEventListener('pointerdown', (e) => {
  if (press) endPress();
  swallowClick = false;
  if (e.button !== 0 || !e.target.closest?.('#dock')) return;
  const pin = e.target.closest('[data-pin]');
  press = { x: e.clientX, y: e.clientY, from: pin ? Number(pin.dataset.pin) : null, dragging: false, later: new Set() };
});
document.addEventListener('pointermove', (e) => {
  if (!press) return;
  if (!(e.buttons & 1)) { endPress(); return; } // släpptes utanför fönstret
  if (press.from !== null && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_START) press.dragging = true;
  if (!press.dragging) return;
  document.body.classList.add('dragging'); $('#tip').hidden = true; unmark();
  const over = pinUnder(e);
  if (over && Number(over.dataset.pin) !== press.from) over.classList.add('dragover');
});
document.addEventListener('pointerup', (e) => {
  if (!press) return;
  if (press.dragging) {
    swallowClick = true;
    const over = pinUnder(e); const { from } = press;
    if (over && Number(over.dataset.pin) !== from) {
      const pinned = [...state.config.pinned];
      const [m] = pinned.splice(from, 1);
      pinned.splice(Number(over.dataset.pin), 0, m);
      save({ pinned }).then(() => renderSlot('apps', true));
    }
  }
  setTimeout(endPress, 0); // först efter att klicket hanterats
});
document.addEventListener('pointercancel', endPress);
window.addEventListener('blur', () => { if (press) endPress(); });
/* Reservlösning: ibland kommer musknappen ner och upp på samma ikon utan att webbläsaren skickar
   något "click" (fönstret är inte aktivt). Då skickas klicket härifrån. */
const CLICKABLE = '#peek [data-hwnd],[data-app],[data-tray],[data-keys],[data-media],[data-w],[data-quick],[data-mode],[data-set],'
  + '#popup [data-menu],#popup [data-act],#popup [data-day],#popup [data-month],#popup [data-pomo],#popup [data-settings],#popup [data-refresh],#popup [data-folder],#popup [data-set],#popup [data-tray]';
const sig = (el) => (el ? el.tagName + JSON.stringify(el.dataset) : '');
let downSig = ''; let seq = 0; let clicked = 0; let downTime = 0;
document.addEventListener('pointerdown', (e) => {
  seq++; downTime = Date.now();
  const el = e.button === 0 ? e.target.closest?.(CLICKABLE) : null;
  downSig = sig(el);
}, true);
document.addEventListener('click', () => { clicked = seq; }, true);
document.addEventListener('pointerup', (e) => {
  const want = downSig; downSig = '';
  if (!want || e.button !== 0 || (press && press.dragging) || Date.now() - downTime > 1500) return;
  const under = document.elementFromPoint(e.clientX, e.clientY)?.closest(CLICKABLE);
  if (!under || sig(under) !== want) return;
  const mine = seq;
  setTimeout(() => {
    if (clicked >= mine) return;
    clicked = mine;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest(CLICKABLE) || under;
    if (target?.isConnected) target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  }, 80);
}, true);
document.addEventListener('dragstart', (e) => { if (e.target.closest?.('#dock')) e.preventDefault(); });
document.addEventListener('click', (e) => { if (swallowClick) { swallowClick = false; e.stopImmediatePropagation(); } }, true);

/* Fönstret täcker hela skärmen men klipps till det som syns: menyraden, dockan och öppna rutor.
   Utanför de delarna finns inget fönster alls, så klick går till programmen bakom. Innanför tar
   Windows hand om musen på vanligt vis, utan att något behöver slås om medan pekaren rör sig. */
let hideTimer; let hiddenSince = 0; let shapeSent = '';
function windowShape() {
  const W = innerWidth; const H = innerHeight; const out = [];
  const add = (left, top, right, bottom) => {
    const x = Math.max(0, Math.floor(left)); const y = Math.max(0, Math.floor(top));
    const width = Math.min(W, Math.ceil(right)) - x; const height = Math.min(H, Math.ceil(bottom)) - y;
    if (width > 0 && height > 0) out.push({ x, y, width, height });
  };
  const body = document.body.classList;
  if (!state.config || body.contains('fullscreen')) return out;
  // med en ruta öppen tar fönstret hela skärmen, så att ett klick utanför stänger den
  if (popup) { add(0, 0, W, H); return out; }
  if (flyBox) add(flyBox.x, flyBox.y, flyBox.x + flyBox.w, flyBox.y + flyBox.h);
  if (peekEl && !peekEl.hidden) { const r = peekEl.getBoundingClientRect(); add(r.left - 6, r.top - 6, r.right + 6, r.bottom + 6); }
  const bar = $('#menubar');
  if (!bar.hidden) add(0, 0, W, bar.offsetHeight + 2);
  const away = body.contains('autohide') && !$('#dockwrap').classList.contains('show');
  hiddenSince = away ? hiddenSince || Date.now() : 0;
  const bg = $('#dockbg');
  // en dold docka räknas med tills den hunnit glida undan
  if (bg && (!away || Date.now() - hiddenSince < 350)) {
    const r = bg.getBoundingClientRect(); const c = state.config;
    const big = mag.x !== null || mag.raf;
    const icon = c.iconSize * (Number($('#dock').style.zoom) || 1);
    const lift = big ? icon * Math.max(0, c.magnifyScale - 1) + 8 : 0;
    const side = 24 + (big ? icon : 0);
    // 22 px extra för märken, skugga och ikoner som hoppar
    add(r.left - side, H - 8 - r.height - 22 - lift, r.right + side, H);
  }
  if (body.contains('autohide')) { const h = $('#hotzone').getBoundingClientRect(); add(h.left, h.top, h.right, H); }
  const tip = $('#tip');
  if (!tip.hidden) { const r = tip.getBoundingClientRect(); add(r.left - 4, r.top - 4, r.right + 4, r.bottom + 4); }
  return out;
}
function sendShape() {
  const rects = windowShape(); const key = JSON.stringify(rects);
  if (key !== shapeSent) { shapeSent = key; api.shape(rects); }
}
setInterval(sendShape, 50);
document.addEventListener('mousemove', (e) => {
  const onDock = !!e.target.closest?.('#dock, #hotzone');
  if (onDock) { clearTimeout(hideTimer); hideTimer = null; $('#dockwrap').classList.add('show'); }
  else if (!popup && !hideTimer) hideTimer = setTimeout(() => { $('#dockwrap').classList.remove('show'); hideTimer = null; }, 500);
  magnify(!popup && inMagnifyZone(e) ? e.clientX : null);
  tipFor = e.target.closest?.('[data-tip]') || null;
  placeTip();
  sendShape();
});
document.addEventListener('mouseleave', () => {
  magnify(null); tipFor = null; $('#tip').hidden = true;
  if (!popup) { clearTimeout(hideTimer); hideTimer = setTimeout(() => { $('#dockwrap').classList.remove('show'); hideTimer = null; }, 500); }
});
api.on('blur', () => closePopup());

function applyAll() {
  applyTheme(state.config);
  document.body.classList.toggle('autohide', state.config.autohide);
  renderDock(true); renderMenubar(); refreshPopup('control', 'tasks', 'calendar', 'trash', 'tray');
}

async function start() {
  const init = await api.init();
  Object.assign(state, { config: init.config, apps: init.apps, system: init.system, weather: init.weather, calendar: init.calendar, media: init.media, trash: init.trash, tray: init.tray || [] });
  setPomo(state.config.focusMin);
  applyAll();
  api.on('config', (c) => {
    const old = state.config; state.config = c;
    if (old.focusMin !== c.focusMin && !pomo.running) setPomo(c.focusMin);
    // bara anteckningar ändrades: rita inte om medan man skriver
    if (JSON.stringify({ ...old, notes: '' }) !== JSON.stringify({ ...c, notes: '' })) applyAll();
  });
  api.on('windows', (w) => {
    const changed = w.title !== state.title;
    state.windows = w.list; state.active = w.active; state.title = w.title;
    document.body.classList.toggle('fullscreen', state.config.hideOnFullscreen && w.fullscreen);
    renderSlot('apps'); if (changed) renderMenubar();
    if (peekEl && !peekEl.hidden) showPeek(peekFor, document.querySelector(`.app-tile[data-app="${peekFor}"]`));
  });
  api.on('apps', (list) => { state.apps = list; renderSlot('apps', true); });
  api.on('system', (s) => { state.system = s; sample(); renderSlot('system'); renderMenubar(); updateStats(); });
  api.on('weather', (w) => { state.weather = w; renderSlot('weather'); renderMenubar(); refreshPopup('weather'); });
  api.on('calendar', (c) => { state.calendar = c; renderSlot('calendar'); refreshPopup('calendar'); });
  api.on('media', (m) => { const same = JSON.stringify(m) === JSON.stringify(state.media); state.media = m; if (!same) { renderSlot('music'); renderMenubar(); refreshPopup('music'); } });
  api.on('trash', (t) => { const same = t.items === state.trash.items; state.trash = t; if (!same) { renderSlot('trash'); refreshPopup('trash'); } });
  api.on('tray', (list) => { state.tray = list; renderSlot('tray'); renderMenubar(); refreshPopup('tray'); });
  setInterval(tickPomo, 1000);
  setInterval(() => { renderSlot('calendar'); renderMenubar(); }, 10000);
  addEventListener('resize', () => { fitDock(); if (popup) placePopup(); });
  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      // stationära datorer rapporterar 100 % och laddning: visa inget då
      const read = () => { state.battery = b.level === 1 && b.charging ? null : { level: b.level, charging: b.charging }; renderMenubar(); renderSlot('battery'); renderSlot('system'); };
      b.onlevelchange = read; b.onchargingchange = read; read();
    });
  }
  startExtras(init);
}

// ---- Miniatyrer, animationer och förhandsvisning av fönster ----
const snapCache = {}; const snapAt = {};
let flyBox = null;     // området som animationen just nu ritar i (släpps igenom av formen)
async function fetchSnaps(hwnds) {
  try {
    const got = await api.thumbs(hwnds);
    for (const k of Object.keys(got || {})) { snapCache[k] = got[k]; snapAt[k] = Date.now(); }
  } catch { /* utan miniatyr hoppar vi över animationen */ }
}
// Flyger en bild av fönstret mellan fönstret och ikonen i dockan (samma sätt som "anden i flaskan" på Mac)
function flyEffect(res, idx) {
  const kind = state.config?.animation || 'genie';
  const snap = snapCache[res.hwnd];
  if (kind === 'off' || !snap) return;
  const restoring = res.act === 'activate';
  if (restoring && !res.wasMin) return;
  const tile = document.querySelector(`.app-tile[data-app="${idx}"]`);
  const ir = tile ? tile.getBoundingClientRect() : { left: innerWidth / 2 - 20, top: innerHeight - 60, width: 40, height: 40 };
  const win = res.rect || { x: innerWidth * 0.2, y: innerHeight * 0.2, w: innerWidth * 0.6, h: innerHeight * 0.6 };
  const tw = Math.max(48, win.w * 0.12); const th = tw * 0.7;
  const small = { x: ir.left + ir.width / 2 - tw / 2, y: ir.top + ir.height / 2 - th / 2, w: tw, h: th };
  const [a, b] = restoring ? [small, win] : [win, small];
  const dx = b.x - a.x; const dy = b.y - a.y; const sx = b.w / a.w; const sy = b.h / a.h;
  const fly = document.createElement('div'); fly.id = 'fly';
  Object.assign(fly.style, { left: a.x + 'px', top: a.y + 'px', width: a.w + 'px', height: a.h + 'px', backgroundImage: `url("${snap}")` });
  document.body.appendChild(fly);
  flyBox = { x: Math.min(a.x, b.x) - 24, y: Math.min(a.y, b.y) - 24, w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x) + 48, h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) + 48 };
  const end = `translate(${dx}px,${dy}px) scale(${sx},${sy})`;
  const mid = `translate(${dx * 0.5}px,${dy * 0.5}px) scale(${(1 + sx) / 2},${(1 + sy) / 2}) skewX(${restoring ? -8 : 8}deg)`;
  const from = restoring ? 0.35 : 1; const to = restoring ? 1 : 0.35;
  let frames; let dur = 380;
  if (kind === 'fade') {
    frames = [{ opacity: restoring ? 0 : 1 }, { opacity: restoring ? 1 : 0 }]; dur = 260;
    Object.assign(fly.style, { left: win.x + 'px', top: win.y + 'px', width: win.w + 'px', height: win.h + 'px' });
  } else if (kind === 'zoom') {
    frames = [{ transform: 'none', opacity: restoring ? 0 : 1 }, { transform: end, opacity: restoring ? 1 : 0 }];
  } else {
    frames = [{ transform: 'none', opacity: from }, { transform: mid, opacity: (from + to) / 2, offset: 0.5 }, { transform: end, opacity: to }];
  }
  if (restoring && kind === 'genie') { fly.style.left = small.x + 'px'; fly.style.top = small.y + 'px'; fly.style.width = small.w + 'px'; fly.style.height = small.h + 'px'; }
  const done = () => { fly.remove(); flyBox = null; };
  const anim = fly.animate(frames, { duration: dur, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' });
  anim.onfinish = done; anim.oncancel = done;
}

// Hovra över en app i dockan: visa alla dess fönster som miniatyrer. Klicka för att öppna rätt fönster.
let peekEl = null; let peekFor = -1; let peekTimer = 0; let peekFetchAt = 0;
function peek() {
  if (!peekEl) {
    peekEl = document.createElement('div'); peekEl.id = 'peek'; peekEl.hidden = true;
    peekEl.addEventListener('pointerenter', () => clearTimeout(peekTimer));
    peekEl.addEventListener('pointerleave', hidePeekSoon);
    peekEl.addEventListener('click', (e) => {
      const card = e.target.closest('[data-hwnd]'); if (!card) return;
      e.stopPropagation(); hidePeek();
      api.window({ action: 'activate', hwnd: Number(card.dataset.hwnd) });
    });
    document.body.appendChild(peekEl);
  }
  return peekEl;
}
function hidePeek() { if (peekEl) peekEl.hidden = true; peekFor = -1; }
function hidePeekSoon() { clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 220); }
function showPeek(idx, tile) {
  const a = shownApps[idx];
  if (!a || !a.windows?.length || !tile || popup) return hidePeek();
  clearTimeout(peekTimer); peekFor = idx;
  const now = Date.now();
  const el = peek();
  el.innerHTML = a.windows.map((w) => `<button class="peek-card${w.hwnd === state.active ? ' on' : ''}" data-hwnd="${w.hwnd}"><span class="peek-img" style="${snapCache[w.hwnd] ? `background-image:url("${snapCache[w.hwnd]}")` : ''}">${snapCache[w.hwnd] ? '' : icon('monitor')}</span><span class="peek-title">${esc(w.title)}</span></button>`).join('');
  el.hidden = false;
  const r = tile.getBoundingClientRect();
  const width = Math.min(innerWidth - 16, a.windows.length * 214 + 20);
  el.style.width = width + 'px';
  el.style.left = Math.max(8, Math.min(innerWidth - width - 8, r.left + r.width / 2 - width / 2)) + 'px';
  el.style.top = Math.max(8, r.top - el.offsetHeight - 12) + 'px';
  if (now - peekFetchAt > 1500 && a.windows.some((w) => !snapCache[w.hwnd] || now - snapAt[w.hwnd] > 1500)) {
    peekFetchAt = now;
    fetchSnaps(a.windows.map((w) => w.hwnd)).then(() => { if (peekFor === idx && !el.hidden) showPeek(idx, tile); });
  }
}
document.addEventListener('pointerover', (e) => {
  const tile = e.target.closest?.('.app-tile.running');
  if (tile && !popup) showPeek(Number(tile.dataset.app), tile);
  else if (e.target.closest?.('#peek')) clearTimeout(peekTimer);
});
document.addEventListener('pointerout', (e) => {
  if (!e.target.closest?.('.app-tile.running, #peek')) return;
  if (e.relatedTarget?.closest?.('.app-tile.running, #peek')) return;
  hidePeekSoon();
});
