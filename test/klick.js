// riktiga musklick på dockan: darr, uppdatering mitt i klicket, drag och reservmusen
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); const errors = []; let fails = 0;
  overlay.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
  const js = (c) => overlay.webContents.executeJavaScript(c);
  const check = (ok, name) => { console.log(ok ? 'ok  ' : 'FEL ', name); if (!ok) fails++; };
  await sleep(3000);
  await js(`addEventListener('mousemove',e=>{if(e.isTrusted&&!window.mine)e.stopImmediatePropagation()},true); window.log=[]; addEventListener('click',e=>{const t=e.target.closest('[data-app]'); if(t) log.push(shownApps[t.dataset.app].name)},true); window.mine=true; addEventListener('pointermove',e=>{if(e.clientX===720&&e.clientY===405)e.stopImmediatePropagation()},true); window.ev=[]; for(const n of ['pointerdown','pointermove','pointerup']) addEventListener(n,e=>ev.push([n,e.buttons,Math.round(e.clientX)].join(':')),true); { let w=state.windows; window.setWin=(v)=>{w=v}; Object.defineProperty(state,'windows',{get:()=>w,set:()=>{}}) }`);
  const mid = (i) => js(`(()=>{const r=document.querySelectorAll('#dock [data-app]')[${i}].getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  const mouse = async (type, p, extra = {}) => { overlay.webContents.sendInputEvent({ type, x: p.x, y: p.y, button: 'left', clickCount: 1, ...extra }); await sleep(60); };
  const down = (p) => mouse('mouseDown', p, { modifiers: ['leftButtonDown'] });
  const move = (p, held) => mouse('mouseMove', p, held ? { modifiers: ['leftButtonDown'] } : {});
  const order = () => js(`state.config.pinned.map(p=>p.name).join()`);
  const clear = () => js(`log.length=0; closePopup()`);
  const before = await order();

  let p = await mid(1); await move(p); await sleep(500); p = await mid(1);
  await down(p); await mouse('mouseUp', p); check(await js(`log.length`) === 1, 'vanligt klick');
  await clear(); p = await mid(1); await down(p); const q = { x: p.x + 11, y: p.y - 5 }; await move(q, true); await mouse('mouseUp', q);
  check(await js(`log.length`) === 1 && await order() === before, 'klick med darr (12 px) öppnar ändå');

  await clear(); p = await mid(2); await down(p);
  await js(`window.node=document.querySelectorAll('#dock [data-app]')[2]; setWin([{hwnd:77,title:'Ny',exe:'C:\\\\\\\\x\\\\\\\\ny.exe',cls:'x'},...state.windows]); renderSlot('apps')`);
  check(await js(`node.isConnected`), 'ikonen byts inte ut medan knappen är nere');
  await mouse('mouseUp', p); await sleep(200);
  check(await js(`log.length`) === 1, 'klick mitt under en uppdatering');
  check(await js(`[...document.querySelectorAll('#dock [data-tip]')].some(e=>e.dataset.tip==='Ny')`), 'uppdateringen görs efteråt');

  const names = () => js(`dockApps().running.map(a=>a.name).join()`);
  await js(`setWin([{hwnd:1,title:'A',exe:'a.exe',cls:'x'},{hwnd:2,title:'B',exe:'b.exe',cls:'x'}])`); const n1 = await names();
  await js(`setWin([...state.windows].reverse())`); check(await names() === n1, 'öppna program byter inte plats när fokus flyttas');

  await clear(); await js(`renderSlot('apps', true)`); await sleep(300);
  const a = await mid(0); await move(a); await sleep(500); const from = await mid(0); const to = await mid(2);
  await js(`ev.length=0`); await down(from); await move({ x: (from.x + to.x) >> 1, y: from.y }, true); await move(to, true); await mouse('mouseUp', to); await sleep(600);
  console.log(await js(`ev.join(' ')`), JSON.stringify([from,to,await js('log')]));
  const after = await order(); check(after !== before && await js(`log.length`) === 0, `dra flyttar utan att öppna (${after.split(',').slice(0, 3)})`);
  p = await mid(1); await move(p); await down(p); await mouse('mouseUp', p); check(await js(`log.length`) === 1, 'klick direkt efter drag');

  console.log(fails, 'fel', JSON.stringify(errors)); app.quit();
}
