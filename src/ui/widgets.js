'use strict';
/* Prestandawidgeten och de nya widgetarna. Varje widget har en ruta i dockan (widgetHtml)
 * och en popup (popups). EXT håller det som händer när man klickar i popupen. */
const live = { net: null, hist: { cpu: [], ram: [], down: [], up: [] }, online: null, disks: [], clips: [], news: null, rates: null };
const timer = { left: 0, end: 0, running: false };
const watch = { start: 0, saved: 0, running: false, laps: [] };
const dice = { values: [6], count: 1, sides: 6 };
const picker = { current: '', used: [] };
const calc = { text: '', history: [] };

const rate = (b) => (b >= 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' MB/s' : b >= 1e3 ? Math.round(b / 1e3) + ' kB/s' : '0 kB/s');
const push = (list, v) => { list.push(v); if (list.length > 60) list.shift(); };
function sample() { push(live.hist.cpu, state.system.cpu); push(live.hist.ram, state.system.ram); }
const tile = (id, cls, ic, tip, extra = '') => square(id, cls, ic, tip, extra);
// ruta med två rader: stort värde och liten text
const info = (id, tip, big, small, cls = '') => `<div class="widget mini2 ${cls}" data-w="${id}" data-tip="${esc(tip)}"><b>${big}</b><span>${small}</span></div>`;
const title = (name, right = '') => `<h2><span>${name}</span>${right}</h2>`;
const act = (name, label, data = '', primary = false) => `<button class="pill${primary ? ' primary' : ''}" data-act="${name}" ${data}>${label}</button>`;
const redraw = (id) => { renderSlot(id); refreshPopup(id); };
const meter = (name, value, cls) => `<span class="meter ${cls}"><u><s style="height:${value}%"></s></u>${name}</span>`;
function graph(series, max) {
  const top = max || Math.max(1000, ...series.flatMap((s) => s.data));
  return `<svg class="graph" viewBox="0 0 236 60" preserveAspectRatio="none">${series.map((s) => `<polyline fill="none" stroke="${s.color}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${s.data.map((v, i) => `${(60 - s.data.length + i) * 4},${58 - Math.min(1, v / top) * 54}`).join(' ')}"/>`).join('')}</svg>`;
}
const mainDisk = () => live.disks[0];
const diskUsed = (d) => Math.round(100 * (1 - d.free / d.total));

/* ---------- prestanda: välj själv vad som syns ---------- */
const SYS = [['cpu', 'Processor'], ['ram', 'Minne'], ['disk', 'Lagring'], ['battery', 'Batteri'], ['net', 'Nätverkstrafik in och ut'], ['ping', 'Internetanslutning och svarstid']];
widgetHtml.system = () => {
  const on = state.config.sysShow;
  const bars = [on.cpu && meter('CPU', state.system.cpu, 'cpu'), on.ram && meter('RAM', state.system.ram, 'ram'),
    on.disk && mainDisk() && meter('DISK', diskUsed(mainDisk()), 'disk'), on.battery && state.battery && meter('BATT', Math.round(state.battery.level * 100), 'batt')].filter(Boolean).join('');
  const n = live.net;
  const speeds = on.net ? `<span class="speeds"><span class="down">${icon('arrow-down')}${n ? rate(n.down) : '–'}</span><span class="up">${icon('arrow-up')}${n ? rate(n.up) : '–'}</span></span>` : '';
  const o = live.online;
  const status = on.ping ? `<span class="online ${o ? (o.ok ? 'yes' : 'no') : ''}">${icon(o && !o.ok ? 'wifi-off' : 'globe')}<small>${o ? (o.ok ? o.ms + ' ms' : 'Offline') : '…'}</small></span>` : '';
  const content = bars + speeds + status;
  return `<div class="widget meters" data-w="system" data-tip="Prestanda och nätverk">${content || icon('gauge')}</div>`;
};
popups.system = () => `${title('Prestanda och nätverk', icon('gauge'))}<div id="sysstats">${sysStats()}</div>
  <p class="shead"><b>Visa i dockan</b></p><div class="choices">${SYS.map(([k, name]) => `<button class="${state.config.sysShow[k] ? 'on' : ''}" data-act="show" data-k="${k}">${name}</button>`).join('')}</div>`;
// bara siffrorna ritas om, så att knapparna ligger stilla
function updateStats() { const box = $('#sysstats'); if (box) box.innerHTML = sysStats(); }
function sysStats() {
  const s = state.system; const n = live.net; const o = live.online;
  return `<div class="statline"><span><i style="background:#22c55e"></i>Processor <b>${s.cpu} %</b></span><span><i style="background:#ff9f0a"></i>Minne <b>${s.ram} %</b></span></div>
    ${graph([{ data: live.hist.cpu, color: '#22c55e' }, { data: live.hist.ram, color: '#ff9f0a' }], 100)}
    <p class="muted">Minne ${fmtSize(s.ramUsed || 0)} av ${fmtSize(s.ramTotal || 0)} · igång ${Math.floor((s.uptime || 0) / 3600)} h ${Math.floor(((s.uptime || 0) % 3600) / 60)} min</p>
    ${n ? `<div class="statline"><span><i style="background:#38bdf8"></i>In <b>${rate(n.down)}</b></span><span><i style="background:#f472b6"></i>Ut <b>${rate(n.up)}</b></span></div>
      ${graph([{ data: live.hist.down, color: '#38bdf8' }, { data: live.hist.up, color: '#f472b6' }])}
      <p class="muted">${n.kind === 'none' ? 'Inget nätverk anslutet' : `${n.kind === 'wifi' ? 'Wifi' : 'Kabel'}: ${esc(n.name)}${n.speed ? ` · ${Math.round(n.speed / 1e6)} Mbit/s` : ''}${n.ip ? ' · ' + esc(n.ip) : ''}`}<br>Sedan datorn startade: ${fmtSize(n.rx)} in, ${fmtSize(n.tx)} ut</p>` : '<p class="muted">Slå på Nätverkstrafik nedan för att se in och ut.</p>'}
    ${o ? `<p class="muted">Internet: <b>${o.ok ? `ansluten, ${o.ms} ms` : 'ingen kontakt'}</b></p>` : ''}
    ${live.disks.map((d) => `<p class="muted">${esc(d.name)} ${fmtSize(d.free)} ledigt av ${fmtSize(d.total)}</p><div class="bar"><s style="width:${diskUsed(d)}%"></s></div>`).join('')}`;
}
EXT.system = {
  open: () => api.refreshStats(),
  click: (el) => save({ sysShow: { ...state.config.sysShow, [el.dataset.k]: !state.config.sysShow[el.dataset.k] } }).then(() => { renderSlot('system'); if (popup) renderPopup(); }),
};

/* ---------- nätverk, internet, lagring, batteri, ljud ---------- */
widgetHtml.net = () => `<div class="widget meters" data-w="net" data-tip="Nätverkstrafik"><span class="speeds"><span class="down">${icon('arrow-down')}${live.net ? rate(live.net.down) : '–'}</span><span class="up">${icon('arrow-up')}${live.net ? rate(live.net.up) : '–'}</span></span></div>`;
popups.net = () => popups.system();
EXT.net = EXT.system;
widgetHtml.internet = () => { const o = live.online; return info('internet', 'Internetanslutning', `<span class="dot ${o ? (o.ok ? 'yes' : 'no') : ''}"></span>${o ? (o.ok ? o.ms + ' ms' : 'Nere') : '…'}`, 'Internet'); };
popups.internet = () => { const o = live.online; return `${title('Internet', icon(o && !o.ok ? 'wifi-off' : 'globe'))}<div class="big">${o ? (o.ok ? `${o.ms}<small> ms</small>` : 'Nere') : '…'}</div><p class="center muted">Svarstiden mäts mot 1.1.1.1 var femte sekund.</p><div class="actions"><button class="pill" data-set="ms-settings:network">Nätverksinställningar</button></div>`; };
EXT.internet = { open: () => api.refreshStats() };
widgetHtml.disk = () => { const d = mainDisk(); return info('disk', 'Lagring', d ? fmtSize(d.free) : '–', 'ledigt'); };
popups.disk = () => `${title('Lagring', icon('hard-drive'))}${live.disks.map((d) => `<p><b>${esc(d.name)}</b> <span class="muted">${fmtSize(d.free)} ledigt av ${fmtSize(d.total)}</span></p><div class="bar"><s style="width:${diskUsed(d)}%"></s></div>`).join('') || '<p class="muted">Läser …</p>'}<div class="actions"><button class="pill" data-set="ms-settings:storagesense">Rensa och hantera</button></div>`;
EXT.disk = EXT.internet;
widgetHtml.battery = () => { const b = state.battery; return info('battery', 'Batteri', b ? Math.round(b.level * 100) + ' %' : icon('battery-full'), b ? (b.charging ? 'laddar' : 'batteri') : 'nätström'); };
popups.battery = () => { const b = state.battery; return `${title('Batteri', icon(b?.charging ? 'battery-charging' : 'battery-medium'))}${b ? `<div class="big">${Math.round(b.level * 100)} %</div><div class="bar"><s style="width:${b.level * 100}%"></s></div><p class="center muted">${b.charging ? 'Laddar' : 'Går på batteri'}</p>` : '<p class="muted">Datorn går på nätström, eller saknar batteri.</p>'}<div class="actions"><button class="pill" data-set="ms-settings:batterysaver">Ströminställningar</button></div>`; };
widgetHtml.volume = () => `<div class="widget stack"><button class="round" data-media="voldown" data-tip="Sänk ljudet">${icon('volume-1')}</button><button class="round" data-media="mute" data-tip="Ljud av/på">${icon('volume-x')}</button><button class="round" data-media="volup" data-tip="Höj ljudet">${icon('volume-2')}</button></div>`;

/* ---------- tid ---------- */
const isoWeek = (date) => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
};
function clockFace(size) {
  const d = new Date(); const m = d.getMinutes(); const h = (d.getHours() % 12) + m / 60;
  const hand = (turn, len, w, color) => `<line x1="20" y1="20" x2="${20 + Math.sin(turn * 2 * Math.PI) * len}" y2="${20 - Math.cos(turn * 2 * Math.PI) * len}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" fill="#fff"/>${Array.from({ length: 12 }, (_, i) => `<circle cx="${20 + Math.sin(i / 6 * Math.PI) * 15.5}" cy="${20 - Math.cos(i / 6 * Math.PI) * 15.5}" r="${i % 3 ? 0.6 : 1.1}" fill="#888"/>`).join('')}${hand(h / 12, 9, 2.6, '#111')}${hand(m / 60, 14, 1.8, '#111')}${hand(d.getSeconds() / 60, 15, 0.7, '#ff3b30')}<circle cx="20" cy="20" r="1.5" fill="#ff3b30"/></svg>`;
}
widgetHtml.clock = () => `<button class="tile" data-w="clock" data-tip="Klocka"><svg viewBox="0 0 40 40" width="100%" height="100%">${clockFace(40)}</svg></button>`;
popups.clock = () => `<div class="center">${clockFace(180)}</div><div class="big">${sv(new Date(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div><p class="center muted">${cap(sv(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p>`;
widgetHtml.week = () => info('week', 'Veckonummer', 'v.' + isoWeek(new Date()), cap(sv(new Date(), { weekday: 'short', day: 'numeric' })));
popups.week = () => {
  const now = new Date(); const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return `${title('Vecka ' + isoWeek(now), icon('calendar-range'))}${Array.from({ length: 6 }, (_, i) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i * 7);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6);
    return `<div class="row"><b>v.${isoWeek(d)}</b><span class="main muted">${sv(d, { day: 'numeric', month: 'short' })} – ${sv(end, { day: 'numeric', month: 'short' })}</span></div>`;
  }).join('')}`;
};
function countdownInfo() {
  const c = state.config.countdown; const now = new Date(); const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date = /^\d{4}-\d\d-\d\d$/.test(c.date) ? new Date(c.date + 'T00:00') : new Date(now.getFullYear(), 11, 24);
  if (!c.date && date < today) date = new Date(now.getFullYear() + 1, 11, 24);
  return { name: c.name || 'Nedräkning', date, days: Math.round((date - today) / 86400000) };
}
widgetHtml.countdown = () => { const c = countdownInfo(); return info('countdown', c.name, c.days >= 0 ? c.days + (c.days === 1 ? ' dag' : ' dagar') : 'Klart', esc(c.name)); };
popups.countdown = () => { const c = countdownInfo(); return `${title(esc(c.name), icon('hourglass'))}<div class="big">${c.days >= 0 ? c.days : 0}</div><p class="center muted">${c.days === 1 ? 'dag' : 'dagar'} kvar till ${sv(c.date, { day: 'numeric', month: 'long', year: 'numeric' })}</p><input class="field" type="text" id="cdname" data-focus maxlength="30" value="${esc(state.config.countdown.name)}" placeholder="Namn, t.ex. Sportlov"><input class="field" type="date" id="cddate" value="${esc(state.config.countdown.date)}" style="margin-top:8px"><div class="actions">${act('save', 'Spara', '', true)}</div>`; };
EXT.countdown = { click: () => { const countdown = { name: $('#cdname').value.trim(), date: $('#cddate').value }; document.activeElement.blur(); save({ countdown }).then(() => redraw('countdown')); } };
const ZONES = { 'America/Los_Angeles': 'Los Angeles', 'America/New_York': 'New York', 'America/Sao_Paulo': 'São Paulo', 'Europe/London': 'London', 'Europe/Stockholm': 'Stockholm', 'Europe/Helsinki': 'Helsingfors', 'Africa/Nairobi': 'Nairobi', 'Asia/Dubai': 'Dubai', 'Asia/Kolkata': 'New Delhi', 'Asia/Bangkok': 'Bangkok', 'Asia/Tokyo': 'Tokyo', 'Australia/Sydney': 'Sydney' };
const timeIn = (zone) => sv(new Date(), { timeZone: zone, hour: '2-digit', minute: '2-digit' });
widgetHtml.worldclock = () => { const z = state.config.worldZones.filter((x) => ZONES[x])[0]; return info('worldclock', 'Världsklocka', z ? timeIn(z) : icon('earth'), z ? ZONES[z] : 'Världen'); };
popups.worldclock = () => `${title('Världsklocka', icon('earth'))}${state.config.worldZones.filter((z) => ZONES[z]).map((z) => `<div class="row"><span class="main">${ZONES[z]}</span><b>${timeIn(z)}</b></div>`).join('') || '<p class="muted">Välj städer nedan.</p>'}<div class="choices">${Object.entries(ZONES).map(([z, n]) => `<button class="${state.config.worldZones.includes(z) ? 'on' : ''}" data-act="zone" data-z="${z}">${n}</button>`).join('')}</div>`;
EXT.worldclock = { click: (el) => { const z = el.dataset.z; const list = state.config.worldZones; save({ worldZones: list.includes(z) ? list.filter((x) => x !== z) : [...list, z] }).then(() => redraw('worldclock')); } };

const timerLeft = () => (timer.running ? Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)) : timer.left || state.config.timerMin * 60);
widgetHtml.timer = () => info('timer', 'Nedräkningstimer', mmss(timerLeft()), timer.running ? 'går' : 'timer', timer.running ? 'lit' : '');
popups.timer = () => `${title('Timer', icon('alarm-clock'))}<div class="big" id="timerbig">${mmss(timerLeft())}</div><div class="actions">${act('toggle', `${icon(timer.running ? 'pause' : 'play')}${timer.running ? 'Pausa' : 'Starta'}`, '', true)}${act('reset', icon('rotate-ccw') + 'Nollställ')}</div><div class="actions">${[1, 2, 3, 5, 10, 15, 20, 30].map((m) => act('set', m + ' min', `data-m="${m}"`)).join('')}</div>`;
EXT.timer = {
  click(el) {
    const a = el.dataset.act;
    if (a === 'toggle') { if (timer.running) { timer.left = timerLeft(); timer.running = false; } else { timer.end = Date.now() + timerLeft() * 1000; timer.running = true; } redraw('timer'); }
    else {
      Object.assign(timer, { running: false, left: 0 });
      if (a === 'set') save({ timerMin: Number(el.dataset.m) }).then(() => redraw('timer')); else redraw('timer');
    }
  },
};
const watchTime = () => watch.saved + (watch.running ? Date.now() - watch.start : 0);
const stamp = (ms) => `${mmss(Math.floor(ms / 1000))},${Math.floor((ms % 1000) / 100)}`;
widgetHtml.stopwatch = () => info('stopwatch', 'Tidtagarur', mmss(Math.floor(watchTime() / 1000)), watch.running ? 'går' : 'tidtagare', watch.running ? 'lit' : '');
popups.stopwatch = () => `${title('Tidtagarur', icon('watch'))}<div class="big" id="watchbig">${stamp(watchTime())}</div><div class="actions">${act('toggle', `${icon(watch.running ? 'pause' : 'play')}${watch.running ? 'Stoppa' : 'Starta'}`, '', true)}${act('lap', 'Varv')}${act('reset', 'Nollställ')}</div>${watch.laps.map((l, i) => `<div class="row"><span class="main">Varv ${watch.laps.length - i}</span><b>${stamp(l)}</b></div>`).join('')}`;
EXT.stopwatch = {
  click(el) {
    const a = el.dataset.act;
    if (a === 'toggle') { if (watch.running) { watch.saved = watchTime(); watch.running = false; } else { watch.start = Date.now(); watch.running = true; } }
    else if (a === 'lap') { if (watchTime()) watch.laps.unshift(watchTime()); }
    else Object.assign(watch, { saved: 0, running: false, laps: [] });
    redraw('stopwatch');
  },
};

/* ---------- sol och måne ---------- */
widgetHtml.sun = () => { const d = state.weather?.daily; const after = d?.sunrise && Date.now() > new Date(d.sunrise[0]) && Date.now() < new Date(d.sunset[0]); return info('sun', 'Solen', d?.sunrise ? (after ? d.sunset[0] : d.sunrise[Date.now() > new Date(d.sunset[0]) ? 1 : 0]).slice(11) : '–', after ? 'solnedgång' : 'soluppgång'); };
popups.sun = () => { const d = state.weather?.daily; return `${title('Solen i ' + esc(state.weather?.city || state.config.city), icon('sunrise'))}${d?.sunrise ? d.time.map((t, i) => `<div class="row"><span class="main">${i ? cap(sv(new Date(t + 'T12:00'), { weekday: 'long' })) : 'Idag'}</span>${icon('sunrise')}<b>${d.sunrise[i].slice(11)}</b>${icon('sunset')}<b>${d.sunset[i].slice(11)}</b></div>`).join('') : '<p class="muted">Hämtas tillsammans med vädret.</p>'}`; };
const MOONS = [['🌑', 'Nymåne'], ['🌒', 'Tilltagande skära'], ['🌓', 'Första kvarteret'], ['🌔', 'Tilltagande måne'], ['🌕', 'Fullmåne'], ['🌖', 'Avtagande måne'], ['🌗', 'Sista kvarteret'], ['🌘', 'Avtagande skära']];
const MONTH = 29.530588853;
const moonAge = () => ((((Date.now() / 86400000 + 2440587.5 - 2451550.1) % MONTH) + MONTH) % MONTH);
const moonNow = () => MOONS[Math.round(moonAge() / MONTH * 8) % 8];
widgetHtml.moon = () => `<button class="tile emoji" data-w="moon" data-tip="${moonNow()[1]}">${moonNow()[0]}</button>`;
popups.moon = () => { const age = moonAge(); const days = (target) => Math.round((target - age + MONTH) % MONTH); return `${title('Månen', icon('moon-star'))}<div class="huge">${moonNow()[0]}</div><p class="center"><b>${moonNow()[1]}</b></p><p class="center muted">Belyst ungefär ${Math.round((1 - Math.cos(age / MONTH * 2 * Math.PI)) * 50)} %<br>Fullmåne om ${days(MONTH / 2)} dagar · nymåne om ${days(0)} dagar</p>`; };

/* ---------- nyheter, valutor, länkar, mappar ---------- */
widgetHtml.news = () => tile('news', 'g3', 'newspaper', 'Nyheter');
popups.news = () => `${title('Nyheter', icon('newspaper'))}${live.news?.items ? live.news.items.map((n, i) => `<button class="row" data-act="open" data-i="${i}"><span class="main wrap">${esc(n.title)}</span></button>`).join('') : `<p class="muted">${esc(live.news?.error || 'Hämtar …')}</p>`}<div class="actions"><button class="pill" data-settings="widgets">Byt nyhetskälla</button></div>`;
EXT.news = {
  open: () => api.news().then((n) => { live.news = n; refreshPopup('news'); }),
  click: (el) => { api.openUrl(live.news.items[el.dataset.i].url); closePopup(); },
};
widgetHtml.rates = () => { const e = live.rates?.rates?.EUR; return info('rates', 'Valutakurser', e ? (1 / e).toFixed(2).replace('.', ',') : '–', '1 EUR i kr'); };
popups.rates = () => `${title('Valutakurser', icon('banknote'))}${live.rates?.rates ? Object.entries(live.rates.rates).map(([k, v]) => `<div class="row"><span class="main">1 ${esc(k)}</span><b>${(1 / v).toFixed(2).replace('.', ',')} kr</b></div>`).join('') + `<p class="muted">Kurser från Frankfurter, ${esc(live.rates.date)}</p>` : `<p class="muted">${esc(live.rates?.error || 'Hämtar …')}</p>`}`;
const loadRates = () => api.rates().then((r) => { live.rates = r; redraw('rates'); });
EXT.rates = { open: loadRates };
widgetHtml.links = () => tile('links', 'g4', 'link', 'Snabblänkar');
popups.links = () => `${title('Snabblänkar', icon('link'))}<div class="linkgrid">${state.config.links.map((l, i) => `<button data-act="open" data-i="${i}">${letterIcon(l.name)}<span>${esc(l.name)}</span></button>`).join('')}</div><div class="actions"><button class="pill" data-settings="widgets">${icon('settings')}Ändra länkar</button></div>`;
EXT.links = { click: (el) => { api.openUrl(state.config.links[el.dataset.i].url); closePopup(); } };
widgetHtml.folders = () => tile('folders', 'g5', 'folders', 'Mappar');
popups.folders = () => `${title('Mappar', icon('folders'))}${[['home', 'house', 'Min mapp'], ['desktop', 'monitor', 'Skrivbordet'], ['documents', 'file-text', 'Dokument'], ['downloads', 'download', 'Hämtade filer'], ['pictures', 'image', 'Bilder'], ['music', 'music-2', 'Musik'], ['videos', 'monitor-down', 'Videoklipp']].map(([f, i, n]) => `<button class="row" data-folder="${f}">${icon(i)}<span class="main">${n}</span></button>`).join('')}`;

/* ---------- verktyg ---------- */
widgetHtml.screenshot = () => `<button class="tile fill g2" data-keys="screenshot" data-mag="screenshot" data-tip="Skärmklipp">${icon('scissors')}</button>`;
widgetHtml.emoji = () => `<button class="tile fill g5" data-keys="emoji" data-mag="emoji" data-tip="Emojis">${icon('smile')}</button>`;
widgetHtml.power = () => tile('power', 'g3', 'power', 'Av/på');
popups.power = () => `${title('Av/på', icon('power'))}${[['lock', 'lock', 'Lås'], ['sleep', 'moon', 'Strömsparläge'], ['logoff', 'log-out', 'Logga ut'], ['restart', 'refresh-cw', 'Starta om'], ['shutdown', 'power', 'Stäng av']].map(([p, i, n]) => `<button class="row" data-act="do" data-p="${p}">${icon(i)}<span class="main">${n}</span></button>`).join('')}`;
EXT.power = {
  click(el) {
    const p = el.dataset.p;
    if (['logoff', 'restart', 'shutdown'].includes(p) && !el.classList.contains('armed')) { el.classList.add('armed'); el.querySelector('.main').textContent = 'Klicka igen för att bekräfta'; return; }
    closePopup(); api.power(p);
  },
};

// räknar utan eval: + - * / ^ % √ och parenteser, med decimalkomma
function calculate(text) {
  const t = text.replace(/\s/g, '').replace(/,/g, '.').replace(/[×x]/g, '*').replace(/[÷:]/g, '/').replace(/−/g, '-');
  let i = 0;
  const take = (c) => (t[i] === c ? (i++, true) : false);
  const primary = () => {
    if (take('(')) { const v = sum(); if (!take(')')) throw new Error(); return v; }
    if (take('√')) return Math.sqrt(primary());
    if (take('π')) return Math.PI;
    const m = /^(\d+\.?\d*|\.\d+)/.exec(t.slice(i));
    if (!m) throw new Error();
    i += m[0].length; return Number(m[0]);
  };
  const power = () => {
    if (take('-')) return -power();
    if (take('+')) return power();
    let v = primary();
    while (take('%')) v /= 100;
    return take('^') ? v ** power() : v;
  };
  const product = () => { let v = power(); for (;;) { if (take('*')) v *= power(); else if (take('/')) v /= power(); else if (t[i] === '(' || t[i] === '√' || t[i] === 'π') v *= power(); else return v; } };
  function sum() { let v = product(); for (;;) { if (take('+')) v += product(); else if (take('-')) v -= product(); else return v; } }
  const v = sum();
  if (i !== t.length || !Number.isFinite(v)) throw new Error();
  return v;
}
const calcShow = (v) => v.toLocaleString('sv-SE', { maximumFractionDigits: 10, useGrouping: false });
const calcResult = () => { try { return calc.text ? '= ' + calcShow(calculate(calc.text)) : ' '; } catch { return ' '; } };
widgetHtml.calculator = () => tile('calculator', 'g2', 'calculator', 'Miniräknare');
popups.calculator = () => `${title('Miniräknare', icon('calculator'))}<input class="field calcin" type="text" id="calcin" data-focus autocomplete="off" value="${esc(calc.text)}" placeholder="t.ex. (3+4)*2,5"><div class="calcout" id="calcout">${esc(calcResult())}</div><div class="keys">${['(', ')', '^', '√', '7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', ',', '%', '+', 'C', '⌫', '='].map((k) => `<button data-act="key" data-k="${k}" class="${k === '=' ? 'eq' : ''}">${{ '*': '×', '/': '÷', '-': '−' }[k] || k}</button>`).join('')}</div>${calc.history.map((h) => `<div class="row muted">${esc(h)}</div>`).join('')}`;
function calcKey(k) {
  const input = $('#calcin');
  if (k === '=') {
    try { const v = calcShow(calculate(calc.text)); calc.history = [`${calc.text} = ${v}`, ...calc.history].slice(0, 4); calc.text = v; } catch { return; }
    input.blur(); renderPopup().then(() => $('#calcin')?.focus()); return;
  }
  calc.text = k === 'C' ? '' : k === '⌫' ? calc.text.slice(0, -1) : calc.text + k;
  input.value = calc.text; $('#calcout').textContent = calcResult(); input.focus();
}
EXT.calculator = { click: (el) => calcKey(el.dataset.k), key: (e) => { if (e.key === 'Enter' && e.target.id === 'calcin') { calcKey('='); return true; } return false; } };

widgetHtml.clipboard = () => tile('clipboard', 'g4', 'clipboard', 'Urklipp', live.clips.length ? `<span class="badge">${live.clips.length}</span>` : '');
popups.clipboard = () => `${title('Urklipp', icon('clipboard'))}${live.clips.map((c, i) => `<button class="row" data-act="copy" data-i="${i}"><span class="main"><div>${esc(c.slice(0, 120))}</div></span></button>`).join('') || '<p class="muted">Det du kopierar visas här.</p>'}<p class="muted">Sparas bara tills Dockan stängs. Klicka för att kopiera igen.</p>${live.clips.length ? `<div class="actions">${act('clear', 'Rensa')}</div>` : ''}`;
EXT.clipboard = { click: (el) => { if (el.dataset.act === 'clear') api.clipClear(); else { api.clipCopy(Number(el.dataset.i)); closePopup(); api.restore(); } } };

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const die = (v) => (dice.sides === 6 ? `<span class="die">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('')}</span>` : `<span class="die num">${v}</span>`);
const randomInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
widgetHtml.dice = () => tile('dice', 'g1', 'dices', 'Tärning');
popups.dice = () => `${title('Tärning', icon('dices'))}<div class="dicebox">${dice.values.map(die).join('')}</div>${dice.values.length > 1 ? `<p class="center">Summa <b>${dice.values.reduce((a, b) => a + b, 0)}</b></p>` : ''}<div class="actions">${act('roll', 'Slå', '', true)}</div><div class="actions">${[1, 2, 3, 4].map((n) => act('count', n + ' st', `data-n="${n}"`, dice.count === n)).join('')}</div><div class="actions">${[6, 8, 10, 12, 20].map((n) => act('sides', 'T' + n, `data-n="${n}"`, dice.sides === n)).join('')}</div>`;
EXT.dice = {
  click(el) {
    const a = el.dataset.act;
    if (a !== 'roll') dice[a] = Number(el.dataset.n);
    dice.values = Array.from({ length: dice.count }, () => 1 + randomInt(dice.sides));
    renderPopup();
  },
};
const names = () => state.config.names.split('\n').map((n) => n.trim()).filter(Boolean);
widgetHtml.picker = () => tile('picker', 'g3', 'user-round', 'Slumpa ett namn');
popups.picker = () => `${title('Slumpa ett namn', icon('user-round'))}<div class="big name">${esc(picker.current || '?')}</div><div class="actions">${act('pick', 'Slumpa', '', true)}${act('reset', 'Börja om')}</div><p class="center muted">${names().length ? `${names().filter((n) => !picker.used.includes(n)).length} av ${names().length} kvar` : 'Skriv ett namn per rad.'}</p><textarea class="field" id="names" style="height:120px" placeholder="Ett namn per rad">${esc(state.config.names)}</textarea><p class="muted">Namnen sparas bara på den här datorn (och i filer du själv exporterar).</p>`;
EXT.picker = {
  click(el) {
    if (el.dataset.act === 'reset') { picker.used = []; picker.current = ''; }
    else {
      let left = names().filter((n) => !picker.used.includes(n));
      if (!left.length) { picker.used = []; left = names(); }
      if (!left.length) return;
      picker.current = left[randomInt(left.length)];
      picker.used.push(picker.current);
    }
    document.activeElement?.blur(); renderPopup();
  },
};
document.addEventListener('input', (e) => {
  if (e.target.id === 'calcin') { calc.text = e.target.value; $('#calcout').textContent = calcResult(); }
  if (e.target.id === 'names') { state.config.names = e.target.value; save({ names: e.target.value }); }
});

/* ---------- start ---------- */
function startExtras(init) {
  state.user = init.user; live.clips = init.clips || [];
  api.on('net', (n) => { live.net = n; push(live.hist.down, n.down); push(live.hist.up, n.up); renderSlot('system'); renderSlot('net'); updateStats(); });
  api.on('online', (o) => { live.online = o; renderSlot('system'); redraw('internet'); updateStats(); });
  api.on('disks', (d) => { live.disks = d; renderSlot('system'); redraw('disk'); });
  api.on('clipboard', (c) => { live.clips = c; redraw('clipboard'); });
  api.refreshStats();
  if (state.config.widgets.some((w) => w.id === 'rates' && w.on)) loadRates();
  setInterval(() => {
    if (state.config.widgets.some((w) => w.id === 'rates' && w.on)) loadRates();
  }, 3600000);
  setInterval(() => {
    if (timer.running && timerLeft() === 0) {
      Object.assign(timer, { running: false, left: 0 });
      refreshPopup('timer');
      new Notification('Tiden är ute', { body: `Timern på ${state.config.timerMin} minuter är klar.` });
    }
    for (const id of ['clock', 'timer', 'stopwatch', 'worldclock', 'week', 'countdown', 'sun', 'moon']) renderSlot(id);
    refreshPopup('clock');
    const big = $('#timerbig'); if (big) big.textContent = mmss(timerLeft());
  }, 1000);
  // tiondelarna i tidtagaruret
  setInterval(() => { const big = $('#watchbig'); if (big && watch.running) big.textContent = stamp(watchTime()); }, 100);
}
