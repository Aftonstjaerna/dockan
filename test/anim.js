// minimering och återställning: en bild flyger mellan fönstret och dockan och tas sedan bort
module.exports = (ctx) => run(ctx).catch((e) => { console.log('FEL', e.message); ctx.app.quit(); });
async function run({ app, overlay }) {
  const sleep = (m) => new Promise((r) => setTimeout(r, m));
  const js = (c) => overlay.webContents.executeJavaScript(c);
  let fails = 0; const check = (ok, name) => { console.log(ok ? 'ok   ' : 'FEL  ', name); if (!ok) fails++; };
  await sleep(3000);
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  for (const kind of ['genie', 'zoom', 'fade']) {
    await js(`state.config.animation='${kind}'; snapCache[777]='${png}'; snapAt[777]=Date.now(); flyEffect({act:'minimize', hwnd:777, rect:{x:200,y:150,w:600,h:400}}, 0); 0`);
    await sleep(60);
    check(await js(`!!document.getElementById('fly')`), `${kind}: bilden flyger`);
    await sleep(600);
    check(await js(`!document.getElementById('fly') && flyBox === null`), `${kind}: bilden är borta efteråt`);
  }
  await js(`state.config.animation='genie'; flyEffect({act:'activate', hwnd:777, wasMin:true, rect:{x:200,y:150,w:600,h:400}}, 0); 0`);
  await sleep(60);
  check(await js(`!!document.getElementById('fly')`), 'återställning: bilden flyger tillbaka');
  await sleep(600);
  await js(`state.config.animation='off'; flyEffect({act:'minimize', hwnd:777, rect:{x:0,y:0,w:300,h:200}}, 0); 0`);
  check(await js(`!document.getElementById('fly')`), 'av: ingen animation');
  console.log(`${fails} fel`);
  app.quit();
}
