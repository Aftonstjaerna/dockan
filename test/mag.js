module.exports = async ({ app, overlay }) => {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); await sleep(2500);
  await overlay.webContents.insertCSS('html{background:#123a8a !important}');
  await overlay.webContents.executeJavaScript(`const r=document.querySelector('[data-app="1"]').getBoundingClientRect(); magnify(r.x+23)`); await sleep(500);
  require('fs').writeFileSync('/tmp/shots/mag2.png', (await overlay.webContents.capturePage({x:200,y:650,width:700,height:159})).toPNG()); app.quit();
};
