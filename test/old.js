module.exports = async ({ app, overlay }) => { await new Promise((r) => setTimeout(r, 2500));
  console.log('OLD', await overlay.webContents.executeJavaScript(`[state.config.theme,state.config.iconSize,state.config.trayPlace,state.config.widgets.map(w=>w.id).join()].join(' | ')`)); app.quit(); };
