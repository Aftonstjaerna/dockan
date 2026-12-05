const fs = require('fs');
module.exports = async ({ app, overlay }) => {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); await sleep(2500);
  const js = (c) => overlay.webContents.executeJavaScript(c);
  await overlay.webContents.insertCSS('html{background:#35406a !important}');
  // stäng ute den riktiga muspekaren i testskärmen
  await js(`for (const t of ['mousemove','mouseleave']) window.addEventListener(t,(e)=>{if(e.isTrusted)e.stopImmediatePropagation()},true)`);
  const move = (x, y) => js(`(()=>{const el=document.elementFromPoint(${x},${y})||document.documentElement;el.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:${x},clientY:${y}}))})()`);
  const r = await js(`JSON.parse(JSON.stringify(document.querySelector('[data-app="2"]').getBoundingClientRect()))`);
  await js(`window.__s=[]; (function f(){__s.push(mag.scales.get('aGoogle Chrome')||1); if(__s.length<40) requestAnimationFrame(f)})()`);
  await move(r.x + 23, r.y + 23); await sleep(900);
  console.log('MAG kurva', await js(`__s.slice(0,16).map(v=>v.toFixed(2)).join(' ')`));
  fs.writeFileSync('/tmp/v11/mag.png', (await overlay.webContents.capturePage({ x: 200, y: 660, width: 760, height: 150 })).toPNG());
  // ovanför dockan men på den uppstickande ikonen: ska hålla kvar
  await move(r.x + 23, r.y - 18); await sleep(400);
  console.log('MAG ovanfor', await js(`[...mag.scales.values()].map(v=>v.toFixed(2)).join(' ')`), 'tip', await js(`document.querySelector('#tip').textContent`));
  await move(700, 300); await sleep(700); console.log('MAG efter', await js(`[...document.querySelectorAll('#dock .tile')].every(e=>!e.style.transform) + ' loop ' + mag.raf`));
  app.quit();
};
