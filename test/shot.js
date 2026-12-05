// Testskript: tar skärmbilder (körs i Linux med demodata)
const fs = require('fs');
module.exports = async ({ app, overlay, openSettings, updateConfig, getSettings }) => {
  const sleep = (m) => new Promise((r) => setTimeout(r, m));
  const out = process.env.OUT;
  const errors = [];
  const watch = (w) => w.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  watch(overlay);
  const js = (c) => overlay.webContents.executeJavaScript(c);
  const shot = async (w, n) => { await sleep(500); fs.writeFileSync(`${out}/${n}.png`, (await w.webContents.capturePage()).toPNG()); };
  await sleep(3500);
  await overlay.webContents.insertCSS('html{background:radial-gradient(circle at 50% 60%,#1d6bff,#03102e 70%) !important}');
  await shot(overlay, 'desk');
  for (const id of ['launcher', 'calendar', 'weather', 'system', 'pomodoro', 'tasks', 'downloads', 'trash', 'music']) {
    await js(`document.querySelector('#dock [data-w="${id}"]').click()`);
    if (id === 'tasks') { await sleep(300); await js(`const i=document.querySelector('#newtask'); i.value='Rätta proven <b>7B</b>'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); }
    await shot(overlay, 'pop-' + id);
    await js(`document.body.click()`);
  }
  await js(`document.querySelector('#menubar [data-w="control"]').click()`); await shot(overlay, 'pop-control');
  await js(`document.body.click(); document.querySelector('[data-app="1"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}))`); await shot(overlay, 'pop-app');
  await js(`document.body.click(); const t=document.querySelector('[data-app="1"]').getBoundingClientRect(); document.querySelector('[data-app="1"]').dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:t.x+20,clientY:t.y+20}))`); await shot(overlay, 'magnify');
  openSettings('look'); await sleep(1500); const s = getSettings(); watch(s);
  await s.webContents.executeJavaScript(`document.querySelector('[data-theme="rose"]').click()`); await shot(s, 'set-look'); await shot(overlay, 'rose');
  for (const p of ['general', 'dock', 'menubar', 'widgets', 'apps', 'calendar', 'backup']) { await s.webContents.executeJavaScript(`document.querySelector('[data-page="${p}"]').click()`); await shot(s, 'set-' + p); }
  updateConfig({ mode: 'light', theme: 'ljus', tint: '#f2f2f7', accent: '#007aff', widgets: [{ id: 'notes', on: true }] }); await sleep(500); await shot(overlay, 'light');
  console.log('ERRORS', JSON.stringify(errors));
  app.quit();
};
