const fs = require('fs');
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay, updateConfig, getSettings }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); const out = '/tmp/v12'; const errors = [];
  overlay.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  const js = (c) => overlay.webContents.executeJavaScript(c);
  const shot = async (n, r) => { await sleep(500); fs.writeFileSync(`${out}/${n}.png`, (await overlay.webContents.capturePage(r)).toPNG()); };
  await sleep(3000);
  await overlay.webContents.insertCSS('html{background:linear-gradient(160deg,#6b8ab5,#d99a8c 55%,#5d4f73) !important}');
  await js(`addEventListener('mousemove',e=>{if(e.isTrusted)e.stopImmediatePropagation()},true)`);
  for (const id of ['ljus', 'aqua', 'serie', 'matrix', 'retro95', 'godis']) {
    updateConfig(await js(`themePatch('${id}')`)); await sleep(300);
    overlay.webContents.send('launcher'); await sleep(600); await shot('th-' + id);
    await js(`(()=>{const el=document.querySelector('.pins [data-item="2"]');const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:r.x+40,clientY:r.y+50}))})()`);
    await shot('thc-' + id); overlay.webContents.send('launcher'); await sleep(300);
  }
  updateConfig(await js(`themePatch('glas')`));
  // tangentbord i biblioteket
  overlay.webContents.send('launcher'); await sleep(500);
  const key = async (keyCode) => { overlay.webContents.sendInputEvent({ type: 'keyDown', keyCode }); overlay.webContents.sendInputEvent({ type: 'keyUp', keyCode }); await sleep(80); };
  overlay.focus(); await sleep(200);
  await key('Down'); await key('Right'); await key('Down'); console.log('SEL', await js(`launcher.sel + ' ' + (document.querySelector('#startbody .sel')?.title)`));
  await key('Escape'); console.log('ESC', await js(`popup?.id || 'stängd'`));
  overlay.webContents.send('launcher'); await sleep(500); for (const c of 'exc') overlay.webContents.sendInputEvent({ type: 'char', keyCode: c }); await sleep(200);
  console.log('SEARCH', await js(`$('#search').value + ' / ' + launcher.found[0]?.name`)); await key('Return'); console.log('ENTER', await js(`popup?.id || 'stängd'`));
  // timern går klart, tidtagaren räknar
  await js(`timer.end=Date.now()+1200;timer.running=true;watch.start=Date.now();watch.running=true`); await sleep(2600);
  console.log('TIMER', await js(`[timer.running, Math.floor(watchTime()/1000)].join()`));
  // förstoring över alla widgetar
  const all = await js(`state.config.widgets.map(w=>w.id)`);
  updateConfig({ widgets: all.map((id) => ({ id, on: true })) }); await sleep(2500);
  console.log('ALLA', await js(`(()=>{const d=document.querySelector('#dock').getBoundingClientRect();return [document.querySelectorAll('#dock [data-slot]').length, Math.round(d.width), document.querySelector('#dock').style.zoom, innerWidth].join()})()`));
  await js(`magnify(900)`); await shot('allw', { x: 0, y: 690, width: 1440, height: 120 }); await js(`magnify(null)`);
  // liten skärm
  overlay.setBounds({ x: 0, y: 0, width: 1024, height: 600 }); await sleep(700);
  overlay.webContents.send('launcher'); await sleep(700); await shot('small');
  console.log('ERRORS', JSON.stringify(errors)); app.quit();
}
