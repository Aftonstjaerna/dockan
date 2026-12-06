// hovra över en öppen app: miniatyrerna visas, och ett klick på en miniatyr går till rätt fönster och stänger listan
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m));
  const js = (c) => overlay.webContents.executeJavaScript(c);
  let fails = 0; const check = (ok, name) => { console.log(ok ? 'ok   ' : 'FEL  ', name); if (!ok) fails++; };
  await sleep(3000);
  const pt = await js(`(()=>{const t=document.querySelector('.app-tile.running');if(!t)return null;const r=t.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),n:shownApps[t.dataset.app].windows.length}})()`);
  check(!!pt, 'det finns en öppen app i dockan');
  if (!pt) { console.log(`${fails} fel`); return app.quit(); }
  overlay.webContents.sendInputEvent({ type: 'mouseMove', x: pt.x, y: pt.y }); await sleep(500);
  const cards = await js(`document.querySelectorAll('#peek .peek-card').length`);
  const hidden = await js(`document.getElementById('peek')?.hidden ?? true`);
  check(!hidden && cards === pt.n, `hovring visar ${pt.n} miniatyr(er) (fick ${cards})`);
  const c = await js(`(()=>{const r=document.querySelector('#peek .peek-card').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  await js(`window.pc = 'none'; document.addEventListener('click', e => { window.pc = e.target.closest('[data-hwnd]')?.dataset.hwnd || 'none' }, true); 0`);
  overlay.webContents.sendInputEvent({ type: 'mouseMove', x: c.x, y: c.y }); await sleep(200);
  overlay.webContents.sendInputEvent({ type: 'mouseDown', x: c.x, y: c.y, button: 'left', clickCount: 1, modifiers: ['leftButtonDown'] });
  overlay.webContents.sendInputEvent({ type: 'mouseUp', x: c.x, y: c.y, button: 'left', clickCount: 1 }); await sleep(400);
  check(await js(`window.pc`) !== 'none', 'klick på miniatyren träffar ett fönsterkort');
  check(await js(`document.getElementById('peek')?.hidden ?? true`) === true, 'förhandsvisningen stängs efter klick');
  console.log(`${fails} fel`);
  app.quit();
}
