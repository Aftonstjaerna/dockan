// högerklicksmenyn: knapparna måste gå att klicka även när webbläsaren inte skickar något vanligt klick
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m));
  const js = (c) => overlay.webContents.executeJavaScript(c);
  let fails = 0; const check = (ok, name) => { console.log(ok ? 'ok   ' : 'FEL  ', name); if (!ok) fails++; };
  await sleep(3000);
  // inga vanliga klick (isTrusted) släpps igenom: bara reservlösningen kan få knapparna att fungera
  await js(`addEventListener('click',e=>{if(e.isTrusted)e.stopImmediatePropagation()},{capture:true}); window.ev=[]`);
  const at = (sel) => js(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  const m = async (type, p, extra = {}) => { overlay.webContents.sendInputEvent({ type, x: p.x, y: p.y, button: 'left', clickCount: 1, ...extra }); await sleep(60); };
  const click = async (p) => { await m('mouseDown', p, { modifiers: ['leftButtonDown'] }); await m('mouseUp', p); await sleep(350); };

  const app0 = await at('#dock [data-app]');
  await js(`document.querySelector('#dock [data-app]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`); await sleep(400);
  check(await js(`!!document.querySelector('#popup [data-menu="info"]')`), 'högerklick visar menyn med Information');
  await click(await at('#popup [data-menu="info"]'));
  check(await js(`!!document.querySelector('#popup dl.info')`), 'Information öppnar informationsvyn');
  check(await js(`!document.querySelector('#popup').hidden`), 'menyn stängs inte');
  await click(await at('#popup [data-menu="back"]'));
  check(await js(`!!document.querySelector('#popup [data-menu="info"]')`), 'Tillbaka går till huvudmenyn');
  await click(await at('#popup [data-menu="info"]'));
  check(await js(`!!document.querySelector('#popup dl.info')`), 'Information igen efter Tillbaka');
  await click(await at('#popup [data-menu="back"]'));
  await click(app0);
  console.log(`${fails} fel`);
  app.quit();
}
