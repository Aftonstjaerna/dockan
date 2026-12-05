module.exports = async ({ app, overlay }) => {
  const sleep = (m) => new Promise((r) => setTimeout(r, m)); await sleep(2500);
  overlay.webContents.on('console-message', (e) => console.log('MAG con', e.message));
  console.log('MAG', await overlay.webContents.executeJavaScript(`(()=>{const log=[];const o=magnify;magnify=(x)=>{log.push(x);o(x);const t=document.querySelector('[data-app="1"]');log.push(t.style.cssText)};const a=document.querySelector('[data-app="1"]'),r=a.getBoundingClientRect();a.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:r.x+23,clientY:r.y+20}));return new Promise(s=>setTimeout(()=>s(JSON.stringify([state.config.magnify,state.config.magnifyScale,log])),600))})()`));
  app.quit();
};
