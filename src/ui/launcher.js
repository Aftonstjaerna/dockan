'use strict';
/* Appbiblioteket: sökruta, fästa program, alla program, senaste filer och strömknapp */
const launcher = { view: 'pinned', recent: [], sel: 0, found: [], armed: '' };
const plain = (a) => ({ name: a.name, path: a.path, exe: a.exe });

popups.launcher = () => `
  <label class="searchbox">${icon('search')}<input id="search" placeholder="Sök efter program och filer" autocomplete="off" spellcheck="false"></label>
  <div id="startbody"></div>
  <footer class="startfoot">
    <span class="user"><i>${esc((state.user || '?').charAt(0).toUpperCase())}</i>${esc(state.user || '')}</span>
    <span class="grow"></span>
    ${[['documents', 'file-text', 'Dokument'], ['downloads', 'download', 'Hämtade filer'], ['pictures', 'image', 'Bilder']].map(([f, i, n]) => `<button class="foot" data-folder="${f}" title="${n}">${icon(i)}</button>`).join('')}
    <button class="foot" data-settings="general" title="Dockans inställningar">${icon('settings')}</button>
    <button class="foot" data-start="power" title="Av/på">${icon('power')}</button>
  </footer>`;

EXT_OPEN.launcher = () => {
  Object.assign(launcher, { view: 'pinned', sel: 0, armed: '' });
  api.recent().then((list) => { launcher.recent = list; if (popup?.id === 'launcher' && !$('#search')?.value) renderStartBody(); });
};

function startIcon(a) {
  const ic = !a.path || a.path.startsWith('demo:') ? '' : ` data-icon="${esc(a.path)}"`;
  return `<div class="tile"><div style="display:contents"${ic}>${letterIcon(a.name)}</div></div>`;
}
const tileButton = (a, i, pin) => `<button class="app" data-item="${i}" title="${esc(a.name)}"${pin ? ' draggable="true"' : ''}>${startIcon(a)}<span>${esc(a.name)}</span></button>`;
const lineButton = (a, i, sub = '') => `<button class="lrow" data-item="${i}">${startIcon(a)}<span class="main"><div>${esc(a.name)}</div>${sub ? `<div class="muted">${sub}</div>` : ''}</span></button>`;
function ago(time) {
  const min = Math.max(1, Math.round((Date.now() - time) / 60000));
  return min < 60 ? `${min} min sedan` : min < 1440 ? `${Math.round(min / 60)} tim sedan` : sv(time, { day: 'numeric', month: 'short' });
}

function renderStart() { renderStartBody(); fillIcons($('#popup .startfoot')); }
function renderStartBody() {
  const body = $('#startbody');
  if (!body) return;
  const q = $('#search').value.trim().toLowerCase();
  const head = (title, button = '') => `<div class="shead"><b>${title}</b>${button}</div>`;
  let html = '';
  if (q) {
    // program som börjar på sökordet först
    const apps = state.apps.filter((a) => a.name.toLowerCase().includes(q))
      .sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q));
    const files = launcher.recent.filter((f) => f.name.toLowerCase().includes(q)).map((f) => ({ ...f, file: true }));
    launcher.found = [...apps, ...files, { name: `Sök på webben efter ”${$('#search').value.trim()}”`, web: $('#search').value.trim() }];
    html = (apps.length ? head('Program') : '') + apps.map((a, i) => lineButton(a, i)).join('')
      + (files.length ? head('Filer') + files.map((f, i) => fileButton(f, apps.length + i)).join('') : '')
      + head('Webben') + `<button class="lrow" data-item="${launcher.found.length - 1}"><div class="tile webtile">${icon('globe')}</div><span class="main"><div>${esc(launcher.found.at(-1).name)}</div></span></button>`;
    launcher.sel = 0;
  } else if (launcher.view === 'all') {
    launcher.found = [...state.apps].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
    let letter = '';
    html = head('Alla program', `<button class="chip" data-start="pinned">${icon('chevron-left')}Tillbaka</button>`)
      + launcher.found.map((a, i) => {
        const l = /\p{L}/u.test(a.name[0]) ? a.name[0].toUpperCase() : '#';
        const h = l !== letter ? `<div class="letterhead">${esc(l)}</div>` : '';
        letter = l;
        return h + lineButton(a, i);
      }).join('');
    launcher.sel = -1;
  } else {
    const pins = state.config.startPins || [];
    const files = state.config.startRecent ? launcher.recent.slice(0, 6) : [];
    launcher.found = [...pins, ...files.map((f) => ({ ...f, file: true }))];
    html = head('Fästa', `<button class="chip" data-start="all">Alla program${icon('chevron-right')}</button>`)
      + (pins.length ? `<div class="pins">${pins.map((a, i) => tileButton(a, i, true)).join('')}</div>` : '<p class="muted empty">Högerklicka på ett program under Alla program för att fästa det här.</p>')
      + (state.config.startRecent ? head('Senaste filer') + (files.length ? `<div class="recent">${files.map((f, i) => fileButton({ ...f, file: true }, pins.length + i)).join('')}</div>` : '<p class="muted empty">Filer du nyligen öppnat visas här.</p>') : '');
    launcher.sel = -1;
  }
  body.innerHTML = html;
  body.scrollTop = 0;
  fillIcons(body);
  markSelected();
}
function fileButton(f, i) {
  const ext = (f.name.split('.').pop() || '').slice(0, 4).toUpperCase();
  const hue = { DOCX: 215, DOC: 215, XLSX: 140, XLS: 140, PPTX: 15, PDF: 355, JPG: 280, PNG: 280 }[ext] ?? 200;
  return `<button class="lrow" data-item="${i}"><div class="tile filetile" style="background:hsl(${hue} 65% 45%)">${esc(ext)}</div><span class="main"><div>${esc(f.name)}</div><div class="muted">${ago(f.time)}</div></span></button>`;
}

function openItem(item) {
  if (!item) return;
  if (item.web) api.openUrl('https://www.google.com/search?q=' + encodeURIComponent(item.web));
  else if (item.file) api.openRecent(item.path);
  else api.launch(item.path);
  closePopup();
}
function markSelected() {
  document.querySelectorAll('#startbody [data-item]').forEach((b) => b.classList.toggle('sel', Number(b.dataset.item) === launcher.sel));
}
function startKey(e) {
  if (e.key === 'Enter' && e.target.id === 'search') { openItem(launcher.found[Math.max(0, launcher.sel)]); return true; }
  const grid = !$('#search').value && launcher.view === 'pinned';
  const cols = grid ? getComputedStyle($('.pins') || $('#startbody')).gridTemplateColumns.split(' ').length : 1;
  let step = { ArrowDown: cols, ArrowUp: -cols }[e.key];
  if (grid || e.target.id !== 'search') step ??= { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  // vänster/höger flyttar textmarkören så länge man söker
  if (step === undefined || (grid && $('#search').value)) return false;
  e.preventDefault();
  launcher.sel = launcher.sel < 0 ? 0 : Math.max(0, Math.min(launcher.found.length - 1, launcher.sel + step));
  markSelected();
  $('#startbody .sel')?.scrollIntoView({ block: 'nearest' });
  return true;
}

function closeMenu() { const m = $('#ctx'); m?.remove(); return !!m; }
function showMenu(x, y, rows) {
  closeMenu();
  const m = document.createElement('div');
  m.id = 'ctx'; m.className = 'glass';
  m.innerHTML = rows.map(([act, ic, label, data = '']) => `<button class="row" data-start="${act}" ${data}>${icon(ic)}${label}</button>`).join('');
  $('#popup').append(m);
  const box = $('#popup').getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(x - box.left, box.width - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y - box.top, box.height - m.offsetHeight - 8)) + 'px';
}
function startMenu(e) {
  const el = e.target.closest('[data-item]');
  const a = el && launcher.found[el.dataset.item];
  if (!a || a.web) { closeMenu(); return; }
  if (a.file) { showMenu(e.clientX, e.clientY, [['open', 'file', 'Öppna', `data-i="${el.dataset.item}"`]]); return; }
  const i = `data-i="${el.dataset.item}"`;
  const pinned = (state.config.startPins || []).findIndex((p) => p.path === a.path);
  const docked = state.config.pinned.some((p) => p.path === a.path);
  showMenu(e.clientX, e.clientY, [
    ['open', 'plus', 'Öppna', i],
    pinned >= 0 ? ['unpin', 'pin-off', 'Lossa från Fästa', i] : ['pin', 'pin', 'Fäst här', i],
    ...(pinned > 0 ? [['first', 'arrow-up', 'Flytta längst fram', i]] : []),
    docked ? ['undock', 'x', 'Ta bort från dockan', i] : ['dock', 'panel-bottom', 'Fäst i dockan', i],
  ]);
}
const savePins = (startPins) => save({ startPins }).then(renderStartBody);
function startClick(t) {
  const el = t('[data-start]');
  if (!el) {
    closeMenu();
    const item = t('[data-item]');
    if (item) { openItem(launcher.found[item.dataset.item]); return true; }
    return false;
  }
  const act = el.dataset.start;
  const a = launcher.found[el.dataset.i];
  const pins = state.config.startPins || [];
  if (act === 'all' || act === 'pinned') { launcher.view = act; closeMenu(); renderStartBody(); $('#search').focus(); }
  else if (act === 'open') openItem(a);
  else if (act === 'pin') { closeMenu(); savePins([...pins, plain(a)]); }
  else if (act === 'unpin') { closeMenu(); savePins(pins.filter((p) => p.path !== a.path)); }
  else if (act === 'first') { closeMenu(); savePins([pins.find((p) => p.path === a.path), ...pins.filter((p) => p.path !== a.path)]); }
  else if (act === 'dock') { closeMenu(); save({ pinned: [...state.config.pinned, plain(a)] }).then(() => renderSlot('apps')); }
  else if (act === 'undock') { closeMenu(); save({ pinned: state.config.pinned.filter((p) => p.path !== a.path) }).then(() => renderSlot('apps')); }
  else if (act === 'power') {
    if (closeMenu()) return true;
    launcher.armed = '';
    const r = el.getBoundingClientRect();
    showMenu(r.right - 200, r.top - 220, [['do', 'lock', 'Lås', 'data-p="lock"'], ['do', 'moon', 'Strömsparläge', 'data-p="sleep"'], ['do', 'log-out', 'Logga ut', 'data-p="logoff"'], ['do', 'refresh-cw', 'Starta om', 'data-p="restart"'], ['do', 'power', 'Stäng av', 'data-p="shutdown"']]);
  } else if (act === 'do') {
    const p = el.dataset.p;
    // kräver ett andra klick, så att inget stängs av misstag
    if (['logoff', 'restart', 'shutdown'].includes(p) && launcher.armed !== p) {
      launcher.armed = p;
      el.classList.add('armed'); el.lastChild.textContent = 'Klicka igen för att bekräfta';
    } else { closePopup(); api.power(p); }
  }
  return true;
}

// dra för att byta ordning på de fästa
let pinFrom = null;
document.addEventListener('dragstart', (e) => { const el = e.target.closest?.('.pins [data-item]'); pinFrom = el ? Number(el.dataset.item) : null; });
document.addEventListener('drop', (e) => {
  const el = e.target.closest?.('.pins [data-item]');
  if (!el || pinFrom === null) return;
  const pins = [...state.config.startPins];
  const [moved] = pins.splice(pinFrom, 1);
  pins.splice(Number(el.dataset.item), 0, moved);
  pinFrom = null;
  savePins(pins);
});
api.on('launcher', () => {
  if (document.body.classList.contains('fullscreen')) return;
  if (popup?.id === 'launcher') { closePopup(); api.restore(); return; }
  popup = null; // byt ruta utan att släppa fokus däremellan
  openPopup('launcher', document.body);
});
