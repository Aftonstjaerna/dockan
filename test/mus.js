// Riktig muspekare (xdotool): klick på dockan når dockan, klick bredvid når fönstret under
const { execFileSync } = require('child_process');
const { BrowserWindow } = require('electron');
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay, updateConfig }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); const errors = []; let fails = 0;
  overlay.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
  const js = (c) => overlay.webContents.executeJavaScript(c);
  const check = (ok, name) => { console.log(ok ? 'ok  ' : 'FEL ', name); if (!ok) fails++; };
  await sleep(2500);
  const under = new BrowserWindow({ x: 0, y: 0, width: 1440, height: 810, frame: false, show: true });
  await under.loadURL('data:text/html,<body style="margin:0;background:%23468;height:100vh"><script>n=0;onmousedown=()=>n++</script>');
  overlay.moveTop(); await sleep(800);
  // utan fönsterhanterare måste ordningen sättas direkt i X
  const xid = String(overlay.getNativeWindowHandle().readUInt32LE(0)); execFileSync('xdotool', ['windowraise', xid]); await sleep(400);
  console.log('  form', await js('shapeSent'));
  const below = () => under.webContents.executeJavaScript('n');
  await js(`window.log=[]; addEventListener('click',e=>{const t=e.target.closest('[data-app],[data-w]'); log.push(t?(t.dataset.w||shownApps[t.dataset.app].name):e.target.id||e.target.tagName)},true)`);
  const x = async (...a) => { execFileSync('xdotool', a.map(String)); await sleep(a[0] === 'click' ? 350 : 450); };
  const move = (p) => x('mousemove', p.x, p.y);
  const centre = (sel) => js(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  const clickOn = async (sel) => { await move(await centre(sel)); const p = await centre(sel); await move(p); await js('log.length=0'); await x('click', 1); return js('log.join()'); };

  await move({ x: 700, y: 400 }); await x('click', 1);
  check(await below() === 1 && await js('log.length') === 0, 'klick på skrivbordet går till fönstret under');
  check(await clickOn('#dock [data-w="trash"]') === 'trash' && await js('popup?.id') === 'trash', 'klick på widget i dockan');
  await move({ x: 200, y: 300 }); await x('click', 1);
  check(await js('popup?.id || ""') === '', 'klick utanför stänger rutan');
  let n = await below(); await x('click', 1); check(await below() === n + 1, 'och därefter når klicken skrivbordet igen');
  let all = 0; const count = await js(`document.querySelectorAll('#dock [data-app]').length`);
  // om och om igen, med pekaren in och ut ur dockan mellan klicken
  for (let i = 0; i < 20; i++) {
    await move({ x: 200 + i * 40, y: 500 });
    const k = i % count; const got = await clickOn(`#dock [data-app="${k}"]`);
    if (got === await js(`shownApps[${k}].name`)) all++; else console.log('  miss', k, got);
  }
  check(all === 20, `20 klick på programikoner: ${all} kom fram`);
  n = await below(); const bg = await js(`(()=>{const r=$('#dockbg').getBoundingClientRect();return {l:r.left,t:r.top}})()`);
  await move({ x: 700, y: 400 }); await move({ x: 700, y: Math.round(bg.t) - 40 }); await x('click', 1); check(await below() === n + 1, 'strax ovanför dockan går klicket igenom');
  await move({ x: Math.max(2, Math.round(bg.l) - 60), y: 780 }); await x('click', 1); check(await below() === n + 2, 'bredvid dockan går klicket igenom');
  check(await clickOn('#menubar [data-w="control"]') === 'control', 'klick i menyraden'); await js('closePopup()');
  await move({ x: 700, y: 400 }); await sleep(600);
  await move(await centre('#dock [data-app="1"]')); await sleep(500);
  const tall = await js(`Math.round(document.querySelector('#dock [data-app="1"]').getBoundingClientRect().height)`);
  require('fs').writeFileSync('/tmp/hover.png', (await overlay.webContents.capturePage({ x: 0, y: 660, width: 800, height: 149 })).toPNG());
  require('fs').writeFileSync('/tmp/hover.raw', ''); execFileSync('sh', ['-c', 'import -window root -crop 800x150+0+660 /tmp/screen.png 2>/dev/null || true']);
  check(tall > 60, `förstoring med riktig pekare (${tall} px)`);
  // inget synligt får hamna utanför det klippta fönstret
  const cut = () => js(`(()=>{const sh=JSON.parse(shapeSent);const bad=[];for(const e of document.querySelectorAll('#dock .tile, #dock .widget, #dock .badge, #dockbg, #tip:not([hidden]), #menubar')){const r=e.getBoundingClientRect();if(!r.width)continue;if(!sh.some(s=>r.left>=s.x-.5&&r.right<=s.x+s.width+.5&&r.top>=s.y-.5&&r.bottom<=s.y+s.height+1.5))bad.push((e.id||e.className)+' '+[r.left,r.top,r.right,r.bottom].map(Math.round))}return bad.join(' | ')})()`);
  const widgets = await js(`state.config.widgets.map(w=>w.id)`);
  const normal = await js(`state.config.widgets`);
  let bad = '';
  for (const [size, scale, all] of [[46, 1.5, false], [64, 2, false], [32, 1.9, true]]) {
    updateConfig({ iconSize: size, magnifyScale: scale, widgets: all ? widgets.map((id) => ({ id, on: true })) : normal }); await sleep(900);
    const box = await js(`(()=>{const r=$('#dockbg').getBoundingClientRect();return {l:r.left,r:r.right,y:r.top+r.height/2}})()`);
    for (const f of [0.01, 0.3, 0.6, 0.99]) { await move({ x: Math.round(box.l + 8 + f * (box.r - box.l - 16)), y: Math.round(box.y) }); const b = await cut(); if (b) bad += `[${size}/${scale}/${f}] ${b} `; }
    await move({ x: 700, y: 300 }); await sleep(500); const b = await cut(); if (b) bad += `[vila ${size}] ${b}`;
  }
  check(!bad, 'inget klipps bort vid förstoring ' + bad);
  updateConfig({ iconSize: 46, magnifyScale: 1.5, widgets: normal }); await sleep(600);
  // dölj automatiskt
  await move({ x: 700, y: 400 }); updateConfig({ autohide: true }); await sleep(1500);
  n = await below(); await move({ x: 700, y: 780 }); await x('click', 1); check(await below() === n + 1, 'dold docka släpper igenom klick');
  await move({ x: 600, y: 808 }); await sleep(700); check(await js(`$('#dockwrap').classList.contains('show')`), 'dockan visas vid nederkanten');
  check(await clickOn('#dock [data-w="trash"]') === 'trash', 'klick på framtagen docka'); await js('closePopup()');
  // biblioteket via kortkommandot
  await move({ x: 700, y: 400 }); overlay.webContents.send('launcher'); await sleep(900);
  check(await clickOn('#popup [data-start="all"]') !== '' && await js(`launcher.view`) === 'all', 'klick i Appbiblioteket');
  console.log(fails, 'fel', JSON.stringify(errors)); app.quit();
}
