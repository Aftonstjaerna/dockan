'use strict';
const api = window.dockan;
const $ = (s) => document.querySelector(s);
let config; let apps = []; let trayItems = []; let info = {}; let calendar = {}; let weather = null;
const PAGES = [['general', 'Allmänt', 'monitor'], ['look', 'Utseende', 'palette'], ['dock', 'Docka', 'panel-bottom'], ['menubar', 'Menyrad', 'panel-top'],
  ['tray', 'Ikoner vid klockan', 'wifi'], ['widgets', 'Widgetar', 'grid-2x2'], ['apps', 'Program i dockan', 'pin'], ['calendar', 'Kalender & väder', 'calendar-days'], ['backup', 'Säkerhetskopia & om', 'archive']];
let shortcutOk = true;
let page = PAGES.some((p) => p[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'general';
let themeQuery = '';
let themeGroup = 'Alla';
const themeGroups = () => ['Alla', ...new Set(Object.values(THEMES).map((t) => t.group))];

const row = (title, hint, control) => `<div class="row"><div class="main">${title}${hint ? `<div class="hint">${hint}</div>` : ''}</div>${control}</div>`;
const toggle = (key, title, hint = '') => row(title, hint, `<input type="checkbox" class="switch" data-key="${key}" ${get(key) ? 'checked' : ''}>`);
const range = (key, title, min, max, step, unit, hint = '') => row(title, hint, `<input type="range" data-key="${key}" min="${min}" max="${max}" step="${step}" value="${get(key)}"><output>${get(key)}${unit}</output>`).replace('<output>', `<output data-unit="${unit}">`);
function swatch(t) {
  const k = t.skin;
  const bar = `background-color:${t.tint};background-image:${k.pattern || 'none'};border-color:${k.edge || '#ffffff40'};box-shadow:${k.shine || 'none'};border-radius:${Math.min(11, t.radius / 2)}px`;
  const dot = `background:${t.accent};border-radius:${(k.tr ?? 0.24) * 14}px`;
  return `<span class="swatch"><span class="mini" style="${esc(bar)}"><i style="${dot}"></i><i style="${dot};opacity:.75"></i><i style="${dot};opacity:.5"></i></span></span>`;
}
const card = (html) => `<div class="card">${html}</div>`;
const get = (key) => key.split('.').reduce((o, k) => o[k], config);

const views = {
  general: () => `<h2>Allmänt</h2><h3>Öppna Appbiblioteket</h3>${card(
    toggle('winKey', 'Windows-tangenten', 'Ett ensamt tryck öppnar Appbiblioteket. Kortkommandon som Win+E fungerar som vanligt.')
    + toggle('ctrlSpace', 'Ctrl + mellanslag', shortcutOk ? 'Stäng av om du behöver kortkommandot i ett annat program.' : '⚠ Ett annat program använder redan kortkommandot.')
    + toggle('startRecent', 'Visa senaste filer i Appbiblioteket'))}
    <h3>Windows</h3>${card(
    toggle('autostart', 'Starta med Windows', 'Dockan startar automatiskt när du loggar in.')
    + toggle('hideTaskbar', 'Ersätt Windows aktivitetsfält', 'Fältet hålls dolt hela tiden (även om Windows tar fram det) och Ctrl+Esc öppnar Appbiblioteket i stället för startmenyn. Allt kommer tillbaka när du avslutar Dockan.')
    + toggle('hideOnFullscreen', 'Göm vid helskärm', 'Dockan och menyraden döljs för filmer, spel och bildspel.'))}
    <h3>Fokustimer</h3>${card(range('focusMin', 'Arbetspass', 5, 90, 5, ' min') + range('breakMin', 'Paus', 1, 30, 1, ' min'))}
    <h3>Avsluta</h3>${card(row('Stäng Dockan helt', 'Du hittar också den här knappen via ikonen nere vid klockan.', '<button data-do="quit">Avsluta Dockan</button>'))}`,
  look: () => `<h2>Utseende</h2><h3>Teman (${Object.keys(THEMES).length} st)</h3><div class="hint">Börja med ett färdigt tema och finjustera sedan längst ner.</div>
    <div class="themebar">
      <input type="text" id="themefilter" placeholder="Sök tema…" value="${esc(themeQuery)}">
      <div class="pills">${themeGroups().map((g) => `<button class="pill ${themeGroup === g ? 'on' : ''}" data-tgroup="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    </div>
    <div id="themelist"></div>
    <h3>Material</h3>${card(
    row('Ljust eller mörkt', '', `<select data-key="mode"><option value="dark" ${config.mode === 'dark' ? 'selected' : ''}>Mörkt</option><option value="light" ${config.mode === 'light' ? 'selected' : ''}>Ljust</option></select>`)
    + row('Färgton', 'Färgen på docka, menyrad och rutor.', `<input type="color" data-key="tint" value="${esc(config.tint)}">`)
    + row('Accentfärg', '', `<input type="color" data-key="accent" value="${esc(config.accent)}">`)
    + range('tintOpacity', 'Täckning', 20, 100, 1, ' %')
    + range('radius', 'Rundade hörn', 0, 32, 1, ' px'))}`,
  dock: () => `<h2>Docka</h2>${card(
    range('iconSize', 'Ikonstorlek', 32, 72, 2, ' px')
    + toggle('magnify', 'Förstora vid muspekaren')
    + range('magnifyScale', 'Förstoring', 1.1, 2, 0.1, '×')
    + toggle('autohide', 'Göm automatiskt', 'Dockan visas när du för muspekaren till skärmens nederkant.')
    + toggle('reserveDock', 'Reservera plats för dockan', 'Maximerade fönster slutar ovanför dockan. Gäller inte när dockan göms automatiskt.')
    + toggle('showRunning', 'Visa öppna program', 'Även program som inte är fästa syns i dockan.'))}`,
  menubar: () => `<h2>Menyrad</h2>${card(toggle('menubar', 'Visa menyraden') + toggle('reserveMenubar', 'Reservera plats', 'Maximerade fönster börjar under menyraden.'))}
    <h3>Innehåll</h3>${card([['music', 'Musik'], ['system', 'Processor och minne'], ['battery', 'Batteri (bärbara datorer)'], ['weather', 'Väder'], ['mode', 'Knapp för ljust/mörkt'], ['control', 'Kontrollcenter'], ['clock', 'Datum och klocka']].map(([k, n]) => toggle('menu.' + k, n)).join(''))}`,
  tray: () => `<h2>Ikoner vid klockan</h2><div class="hint">Programmens ikoner från Windows meddelandefält. Vänsterklick och högerklick fungerar som vanligt.</div>
    ${card(row('Visa ikonerna', 'Är menyraden avstängd hamnar de i dockan.', `<select data-key="trayPlace">${[['menubar', 'I menyraden (standard)'], ['dock', 'I dockan'], ['off', 'Visa inte']].map(([v, n]) => `<option value="${v}" ${config.trayPlace === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`))}
    <h3>Vilka ska synas?</h3><div class="hint">Avstängda ikoner ligger bakom pilen. Saknas ett programs ikon: avsluta programmet och starta det igen.</div>
    ${card(trayItems.map((t) => row(`<span class="trayname"><img src="${t.icon}" alt="">${esc(t.name)}</span>`, esc(t.tip), `<input type="checkbox" class="switch" data-trayshow="${esc(t.key)}" ${config.trayHidden.includes(t.key) ? '' : 'checked'}>`)).join('') || '<div class="row hint">Inga ikoner har hittats än.</div>')}`,
  widgets: () => `<h2>Widgetar (${config.widgets.length} st)</h2><div class="hint">Slå på och av, och ändra ordningen från vänster till höger. Nya widgetar är avstängda från början. Längst ner finns inställningar för några av dem.</div>
    ${card(config.widgets.map((w, i) => row(WIDGETS[w.id][0], WIDGETS[w.id][1], `<button data-up="${i}" title="Åt vänster" ${i ? '' : 'disabled'}>${icon('arrow-up')}</button><button data-down="${i}" title="Åt höger" ${i < config.widgets.length - 1 ? '' : 'disabled'}>${icon('arrow-down')}</button><input type="checkbox" class="switch" data-widget="${i}" ${w.on ? 'checked' : ''}>`)).join(''))}
    <h3>Prestandawidgeten visar</h3>${card([['cpu', 'Processor'], ['ram', 'Minne'], ['net', 'Nätverkstrafik in och ut'], ['ping', 'Internetanslutning och svarstid'], ['disk', 'Lagring'], ['battery', 'Batteri']].map(([k, n]) => toggle('sysShow.' + k, n, k === 'ping' ? 'Kontaktar 1.1.1.1 var femte sekund.' : '')).join(''))}
    <h3>Snabblänkar</h3>${card(config.links.map((l, i) => row(esc(l.name), esc(l.url), `<button data-unlink="${i}">${icon('x')}</button>`)).join('')
    + row('Namn', '', '<input type="text" id="linkname" maxlength="30">') + row('Adress', '', '<input type="url" id="linkurl" placeholder="https://…" style="width:300px">') + row('', '', `<button data-do="addlink">${icon('plus')}Lägg till länk</button>`))}
    <h3>Nyheter</h3>${card(row('RSS-adress', '', `<input type="url" data-key="newsUrl" value="${esc(config.newsUrl)}" style="width:300px">`))}`,
  apps: () => `<h2>Program i dockan</h2><div class="hint">Du kan också dra ikonerna i dockan för att byta plats, eller högerklicka för att fästa och ta bort.</div>
    ${card(config.pinned.map((a, i) => row(esc(a.name), esc(a.path), `<button data-pup="${i}" ${i ? '' : 'disabled'}>${icon('arrow-up')}</button><button data-pdown="${i}" ${i < config.pinned.length - 1 ? '' : 'disabled'}>${icon('arrow-down')}</button><button data-unpin="${i}">${icon('x')}</button>`)).join('') || '<div class="row hint">Inga fästa program.</div>')}
    <h3>Lägg till</h3><button data-do="pick">${icon('plus')}Välj fil eller genväg …</button>
    <input type="text" class="full" id="filter" placeholder="Eller sök bland datorns program …"><div class="card applist" id="applist"></div>`,
  calendar: () => `<h2>Kalender & väder</h2><h3>Kalendrar</h3><div class="hint">Klistra in en <b>hemlig iCal-adress</b>. Den ger bara läsbehörighet och sparas på den här datorn. Dela den inte med någon.<br>
    • Google Kalender: Inställningar → din kalender → ”Hemlig adress i iCal-format” (skolkonton kan ha den avstängd)<br>• Outlook: Inställningar → Kalender → Delade kalendrar → Publicera → ICS-länk<br>• iCloud: delningsikonen → Offentlig kalender → kopiera länken</div>
    ${card(config.calendars.map((c, i) => row(esc(c.name), 'Adressen är sparad', `<button data-uncal="${i}">${icon('x')}Ta bort</button>`)).join('')
    + row('Namn', '', '<input type="text" id="calname" placeholder="Jobbet">') + row('iCal-adress', '', '<input type="url" id="calurl" placeholder="https://… eller webcal://…" style="width:300px">')
    + row(`<span class="hint">${calendarStatus()}</span>`, '', `<button data-do="addcal">${icon('plus')}Lägg till</button>`)
    + range('calendarRefresh', 'Uppdatera var', 5, 60, 5, ' min'))}
    <h3>Väder</h3><div class="hint">Gratis data från Open-Meteo, utan konto eller nyckel.</div>
    ${card(row('Ort', '<span id="wstatus">' + weatherStatus() + '</span>', `<input type="text" data-key="city" value="${esc(config.city)}">`)
    + row('Enhet', '', `<select data-key="units"><option value="C" ${config.units === 'C' ? 'selected' : ''}>°C</option><option value="F" ${config.units === 'F' ? 'selected' : ''}>°F</option></select>`))}`,
  backup: () => `<h2>Säkerhetskopia & om</h2>${card(
    row('Spara inställningarna', 'Filen innehåller även dina hemliga kalenderadresser, uppgifter och anteckningar.', '<button data-do="export">Exportera …</button>')
    + row('Hämta inställningar', 'Importera bara filer som du själv har skapat: de styr vilka program dockan startar.', '<button data-do="import">Importera …</button>')
    + row('Återställ allt', '<span id="resethint">Tar bort alla egna val.</span>', '<button data-do="reset">Återställ</button>'))}
    <h3>Om Dockan</h3><div class="hint">Version ${esc(info.version)}. Byggd med Electron och Koffi. Ikoner från Lucide. Väder från Open-Meteo.</div>`,
};
const calendarStatus = () => (calendar.error ? '⚠ ' + esc(calendar.error) : config.calendars.length ? `${calendar.events?.length || 0} händelser inlästa` : 'Ingen kalender ansluten');
const weatherStatus = () => (weather?.current ? `${esc(weather.city)}: ${Math.round(weather.current.temperature_2m)}°` : esc(weather?.error || 'Hämtar …'));

function renderThemes() {
  const el = $('#themelist');
  if (!el) return;
  const q = themeQuery.trim().toLowerCase();
  const groups = [...new Set(Object.values(THEMES).map((t) => t.group))].filter((g) => themeGroup === 'Alla' || g === themeGroup);
  const html = groups.map((g) => {
    const items = Object.entries(THEMES).filter(([, t]) => t.group === g && (!q || t.name.toLowerCase().includes(q) || t.group.toLowerCase().includes(q)));
    if (!items.length) return '';
    return `<h3>${esc(g)} (${items.length})</h3>${card(`<div class="themes">${items.map(([id, t]) => `<button class="${config.theme === id ? 'on' : ''}" data-theme="${id}">${swatch(t)}${esc(t.name)}</button>`).join('')}</div>`)}`;
  }).join('');
  el.innerHTML = html || card('<div class="row hint">Inga teman matchar sökningen.</div>');
}
function renderList() {
  const q = $('#filter').value.toLowerCase();
  $('#applist').innerHTML = apps.map((a, i) => [a, i]).filter(([a]) => a.name.toLowerCase().includes(q) && !config.pinned.some((p) => p.path === a.path))
    .map(([a, i]) => row(esc(a.name), '', `<button data-pin="${i}">${icon('pin')}Fäst</button>`)).join('') || '<div class="row hint">Inga träffar.</div>';
}
function render() {
  applyTheme(config);
  document.body.classList.remove('light');
  const y = $('main').scrollTop;
  $('aside').innerHTML = `<h1>${icon('sparkles')}Dockan</h1>` + PAGES.map(([id, n, i]) => `<button class="${id === page ? 'on' : ''}" data-page="${id}">${icon(i)}${n}</button>`).join('');
  $('main').innerHTML = views[page]();
  if (page === 'apps') renderList();
  if (page === 'look') renderThemes();
  $('main').scrollTop = y;
}
async function save(patch) { config = await api.setConfig(patch); render(); }
const swap = (list, a, b) => { const c = [...list]; [c[a], c[b]] = [c[b], c[a]]; return c; };
function patchFor(key, value) {
  const [a, b] = key.split('.');
  return b ? { [a]: { ...config[a], [b]: value } } : { [a]: value };
}

let armed = false;
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.page) { page = d.page; $('main').scrollTop = 0; render(); }
  else if (d.tgroup) {
    themeGroup = d.tgroup;
    document.querySelectorAll('.pill[data-tgroup]').forEach((p) => p.classList.toggle('on', p.dataset.tgroup === themeGroup));
    renderThemes();
  }
  else if (d.theme) save(themePatch(d.theme));
  else if (d.up) save({ widgets: swap(config.widgets, +d.up, +d.up - 1) });
  else if (d.down) save({ widgets: swap(config.widgets, +d.down, +d.down + 1) });
  else if (d.pup) save({ pinned: swap(config.pinned, +d.pup, +d.pup - 1) });
  else if (d.pdown) save({ pinned: swap(config.pinned, +d.pdown, +d.pdown + 1) });
  else if (d.unpin) save({ pinned: config.pinned.filter((x, i) => i !== +d.unpin) });
  else if (d.pin) save({ pinned: [...config.pinned, apps[+d.pin]] });
  else if (d.uncal) save({ calendars: config.calendars.filter((x, i) => i !== +d.uncal) });
  else if (d.do === 'pick') { const a = await api.pickApp(); if (a) save({ pinned: [...config.pinned, a] }); }
  else if (d.do === 'addcal') {
    const url = $('#calurl').value.trim();
    if (!/^(https?|webcal):\/\/\S+/i.test(url)) { $('#calurl').style.borderColor = '#ff453a'; $('#calurl').focus(); return; }
    calendar = {};
    save({ calendars: [...config.calendars, { name: $('#calname').value.trim() || 'Kalender ' + (config.calendars.length + 1), url }] });
  } else if (d.unlink) save({ links: config.links.filter((x, i) => i !== +d.unlink) });
  else if (d.do === 'addlink') {
    let url = $('#linkurl').value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) { $('#linkurl').style.borderColor = '#ff453a'; $('#linkurl').focus(); return; }
    save({ links: [...config.links, { name: $('#linkname').value.trim() || new URL(url).hostname, url }] });
  } else if (d.do === 'quit') api.quit();
  else if (d.do === 'export') api.exportConfig();
  else if (d.do === 'import') api.importConfig();
  else if (d.do === 'reset') {
    if (!armed) { armed = true; b.textContent = 'Klicka igen för att återställa'; setTimeout(() => { armed = false; if (page === 'backup') render(); }, 4000); }
    else { armed = false; config = await api.resetConfig(); render(); }
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'filter') renderList();
  if (t.id === 'themefilter') { themeQuery = t.value; renderThemes(); }
  if (t.type === 'range') t.nextElementSibling.textContent = t.value + t.nextElementSibling.dataset.unit;
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.widget) save({ widgets: config.widgets.map((w, i) => (i === +t.dataset.widget ? { ...w, on: t.checked } : w)) });
  else if (t.dataset.trayshow !== undefined) {
    const k = t.dataset.trayshow;
    save({ trayHidden: t.checked ? config.trayHidden.filter((x) => x !== k) : [...config.trayHidden, k] });
  } else if (t.dataset.key) {
    const v = t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value.trim();
    if (v !== '') save(patchFor(t.dataset.key, v));
  }
});
api.on('tray', (list) => { const sig = (l) => l.map((t) => t.key + t.tip).join(); const changed = sig(list) !== sig(trayItems); trayItems = list; if (changed && page === 'tray') render(); });
api.on('page', (p) => { if (PAGES.some((x) => x[0] === p)) { page = p; render(); } });
api.on('config', (c) => { const same = JSON.stringify(c) === JSON.stringify(config); config = c; if (!same) render(); });
api.on('calendar', (c) => { calendar = c; if (page === 'calendar' && !$('#calurl')?.value) render(); });
api.on('weather', (w) => { weather = w; const el = $('#wstatus'); if (el) el.innerHTML = weatherStatus(); });
(async () => {
  info = await api.init();
  ({ config, apps, calendar, weather } = info);
  trayItems = info.tray || [];
  shortcutOk = info.shortcutOk;
  render();
})();
