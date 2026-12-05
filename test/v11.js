const fs = require('fs');
module.exports = async ({ app, overlay, openSettings, updateConfig, getSettings }) => {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); const out = '/tmp/v11'; const errors = [];
  const watch = (w) => w.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  watch(overlay); const js = (c) => overlay.webContents.executeJavaScript(c);
  const shot = async (w, n, r) => { await sleep(350); fs.writeFileSync(`${out}/${n}.png`, (await w.webContents.capturePage(r)).toPNG()); };
  await sleep(2500);
  await overlay.webContents.insertCSS('html{background:linear-gradient(160deg,#6b5a86,#d98a5c 45%,#23243f) !important}');
  const fake = await js(`(()=>{const mk=(c)=>{const x=document.createElement('canvas');x.width=x.height=32;const g=x.getContext('2d');g.fillStyle=c;g.beginPath();g.arc(16,16,14,0,7);g.fill();return x.toDataURL()};return ['#5865f2','#e33','#2a9','#fb0','#888'].map((c,i)=>({nr:i+1,key:'k'+i,tip:'Program '+i,name:'Program '+i,icon:mk(c)}))})()`);
  const send = () => { overlay.webContents.send('tray', fake); getSettings()?.webContents.send('tray', fake); };
  send(); updateConfig({ trayHidden: ['k4'] }); await sleep(500);
  await shot(overlay, 'bar', { x: 700, y: 0, width: 740, height: 32 });
  await js(`document.querySelector('#menubar [data-w="tray"]').click()`); await shot(overlay, 'more'); await js(`document.body.click()`);
  updateConfig({ trayPlace: 'dock' }); await sleep(400); send(); await shot(overlay, 'traydock', { x: 150, y: 700, width: 1140, height: 110 });
  // förstoring: mät bildrutor och att ikonerna inte överlappar
  const m = await js(`(async()=>{const r=document.querySelector('#dock').getBoundingClientRect();const log=[];let last=performance.now(),run=true;const f=(t)=>{log.push(t-last);last=t;if(run)requestAnimationFrame(f)};requestAnimationFrame(f);
    for(let i=0;i<60;i++){magnify(r.left+60+i*4);await new Promise(s=>setTimeout(s,16))}run=false;await new Promise(s=>setTimeout(s,400));
    const b=[...document.querySelectorAll('#dock .tile, #dock .widget, #dock .sep')].map(e=>e.getBoundingClientRect());let overlap=0;for(let i=1;i<b.length;i++)overlap=Math.max(overlap,b[i-1].right-b[i].left);
    const bg=document.querySelector('#dockbg').getBoundingClientRect();log.sort((a,b)=>a-b);return JSON.stringify({frames:log.length,median:log[log.length>>1],overlap,inside:b[0].left>=bg.left&&b.at(-1).right<=bg.right,settled:mag.raf})})()`);
  console.log('MAG', m); await shot(overlay, 'mag', { x: 150, y: 670, width: 1140, height: 140 });
  await js(`magnify(null)`); await sleep(600); console.log('RESET', await js(`[...document.querySelectorAll('#dock .tile')].every(e=>!e.style.transform)`));
  updateConfig({ trayPlace: 'menubar' }); await sleep(300); send();
  const ids = await js(`Object.keys(THEMES)`); console.log('TEMAN', ids.length);
  for (const id of ids) {
    const p = await js(`themePatch('${id}')`); updateConfig(p); await sleep(150);
    await js(`document.querySelector('#popup').hidden||document.body.click()`);
    await shot(overlay, 't-' + id, { x: 250, y: 724, width: 940, height: 86 });
    await shot(overlay, 'm-' + id, { x: 640, y: 0, width: 800, height: 30 });
    if (['godis', 'regnbage', 'serie', 'matrix', 'retro95'].includes(id)) { await js(`document.querySelector('#dock [data-w="calendar"]').click()`); await shot(overlay, 'p-' + id, { x: 450, y: 350, width: 520, height: 390 }); await js(`document.body.click()`); }
  }
  openSettings('look'); await sleep(1500); const s = getSettings(); watch(s); await shot(s, 'set-look'); await s.webContents.executeJavaScript(`document.querySelector('main').scrollTop=600`); await shot(s, 'set-look2');
  await s.webContents.executeJavaScript(`document.querySelector('[data-page="tray"]').click()`); send(); await sleep(400); await shot(s, 'set-tray');
  console.log('ERRORS', JSON.stringify(errors)); app.quit();
};
