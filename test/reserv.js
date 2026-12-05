// utan webbläsarens "click" ska reservlösningen ändå öppna ikonen, och bara en gång
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m));
  const js = (c) => overlay.webContents.executeJavaScript(c);
  await sleep(3000);
  // tar bort alla äkta click-händelser (isTrusted) så att bara reservlösningen kan lösa det
  await js(`addEventListener('click',e=>{if(e.isTrusted)e.stopImmediatePropagation()},{capture:true}); window.n=0; addEventListener("click",e=>{if(!e.isTrusted&&e.target.closest("[data-app]"))n++},true); 0`);
  // eget klick-lager före vårt: räkna det som kommer fram till dokumentets bubbling-lyssnare
  const r = await js(`(()=>{const r=document.querySelectorAll('#dock [data-app]')[1].getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
  const m = async (type, extra = {}) => { overlay.webContents.sendInputEvent({ type, x: r.x, y: r.y, button: 'left', clickCount: 1, ...extra }); await sleep(60); };
  await m('mouseMove'); await sleep(400);
  await m('mouseDown', { modifiers: ['leftButtonDown'] }); await m('mouseUp'); await sleep(400);
  const n = await js('n');
  console.log(n === 1 ? 'ok   reservklick (1 gång)' : 'FEL  reservklick ' + n);
  app.quit();
}
