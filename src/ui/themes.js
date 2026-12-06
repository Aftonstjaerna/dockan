'use strict';
// Varje tema: färger (går att finjustera i inställningarna) och ett "skinn" med mönster, kant, glans och typsnitt.
(() => {
  const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}")`;
  const lin = (deg, ...stops) => `linear-gradient(${deg}deg,${stops.join(',')})`;
  const dots = (color, size, r = 1.2) => `radial-gradient(circle,${color} ${r}px,transparent ${r + 0.6}px) 0 0/${size}px ${size}px`;
  const grid = (color, size) => `linear-gradient(${color} 1px,transparent 1px) 0 0/${size}px ${size}px,linear-gradient(90deg,${color} 1px,transparent 1px) 0 0/${size}px ${size}px`;
  const gloss = (a = 0.55, b = 0.15) => lin(180, `rgba(255,255,255,${a}) 0%`, `rgba(255,255,255,${b}) 48%`, 'rgba(255,255,255,0) 50%', 'rgba(255,255,255,.12) 100%');
  const glow = (c) => `0 0 12px ${c},inset 0 0 10px ${c}`;
  const mono = 'Consolas,"Cascadia Mono",monospace';
  const stars = svg(120, 60, "<g fill='white'><circle cx='9' cy='12' r='1'/><circle cx='47' cy='40' r='.7'/><circle cx='71' cy='9' r='1.4'/><circle cx='98' cy='33' r='.8'/><circle cx='26' cy='52' r='.6'/><circle cx='112' cy='54' r='1'/></g>");

  // [namn, grupp, läge, färgton, täckning, accent, hörn, skinn]
  const T = {};
  const add = (id, name, group, mode, tint, tintOpacity, accent, radius, skin = {}) => { T[id] = { name, group, mode, tint, tintOpacity, accent, radius, skin }; };

  add('glas', 'Flytande glas', 'Glas', 'dark', '#16283f', 52, '#1583ff', 22, { pattern: lin(180, 'rgba(255,255,255,.20)', 'rgba(255,255,255,.03) 45%', 'rgba(255,255,255,.10)'), edge: 'rgba(255,255,255,.38)', shine: 'inset 0 1px 1px rgba(255,255,255,.65),inset 0 -1px 1px rgba(255,255,255,.25)' });
  add('klarglas', 'Klarglas', 'Glas', 'dark', '#8fb4d8', 22, '#35c2ff', 26, { pattern: lin(135, 'rgba(255,255,255,.34)', 'rgba(255,255,255,.02) 30%', 'rgba(255,255,255,.02) 70%', 'rgba(255,255,255,.22)'), edge: 'rgba(255,255,255,.6)', shine: 'inset 0 2px 3px rgba(255,255,255,.7),0 6px 22px rgba(0,0,0,.28)', ink: '#ffffff' });
  add('frost', 'Frostat glas', 'Glas', 'light', '#eef4fb', 70, '#2f7cf6', 18, { pattern: dots('rgba(255,255,255,.8)', 5, 0.6), edge: 'rgba(255,255,255,.95)', shine: 'inset 0 1px 0 #fff,0 4px 18px rgba(0,0,0,.2)' });
  add('rokglas', 'Rökfärgat glas', 'Glas', 'dark', '#050608', 45, '#c9d4e3', 18, { pattern: gloss(0.14, 0.04), edge: 'rgba(255,255,255,.2)' });
  add('aqua', 'Aqua', 'Glas', 'light', '#d7dfe9', 94, '#1a7ff0', 14, { pattern: `${gloss(0.75, 0.3)},repeating-linear-gradient(180deg,rgba(255,255,255,.65) 0 1px,rgba(110,130,160,.16) 1px 3px)`, edge: '#8b9bb0', shine: 'inset 0 1px 0 #fff,0 5px 16px rgba(0,0,0,.35)', font: '"Lucida Grande","Lucida Sans Unicode",sans-serif', tr: 0.32 });
  add('aquabla', 'Aqua djupblå', 'Glas', 'dark', '#0a66c8', 82, '#6fe0ff', 24, { pattern: `${gloss(0.6, 0.18)},radial-gradient(ellipse at 50% 120%,rgba(120,235,255,.75),transparent 65%)`, edge: '#8fdcff', shine: 'inset 0 1px 2px rgba(255,255,255,.8),0 4px 18px rgba(0,60,140,.5)' });
  add('bubbla', 'Såpbubbla', 'Glas', 'light', '#f4f0ff', 38, '#b45cff', 32, { pattern: lin(110, 'rgba(255,120,200,.38)', 'rgba(255,230,120,.30)', 'rgba(110,240,200,.32)', 'rgba(110,170,255,.38)', 'rgba(210,130,255,.38)'), edge: 'rgba(255,255,255,.9)', shine: 'inset 0 3px 8px rgba(255,255,255,.85),inset 0 -4px 10px rgba(160,120,255,.35)', tr: 0.5 });
  add('holo', 'Hologram', 'Glas', 'dark', '#2a1f55', 60, '#6ffff0', 16, { pattern: 'repeating-linear-gradient(115deg,rgba(255,0,170,.28) 0 30px,rgba(255,220,0,.2) 60px,rgba(0,255,210,.26) 90px,rgba(90,110,255,.3) 120px,rgba(255,0,170,.28) 150px)', edge: 'rgba(190,255,250,.7)', shine: 'inset 0 1px 2px rgba(255,255,255,.6)' });

  add('mork', 'Mörk', 'Enkla', 'dark', '#1c1c1e', 84, '#0a84ff', 18);
  add('ljus', 'Ljus', 'Enkla', 'light', '#f2f2f7', 82, '#007aff', 18);
  add('mica', 'Mica', 'Enkla', 'dark', '#20262b', 94, '#00b7e8', 8, { tr: 0.16 });
  add('minimal', 'Minimal', 'Enkla', 'dark', '#0b0b0b', 92, '#e8e8e8', 10, { edge: 'transparent', shine: 'none' });
  add('midnatt', 'Midnatt', 'Enkla', 'dark', '#1b1440', 86, '#7c5cff', 20);
  add('rose', 'Roséguld', 'Enkla', 'dark', '#3a0f24', 82, '#f50a85', 20, { edge: '#c9975f' });
  add('pastell', 'Pastell', 'Enkla', 'light', '#fdf1f6', 94, '#ff7aa8', 24, { pattern: lin(90, '#ffd9e6aa', '#fff2c9aa', '#d6f5dfaa', '#d7e8ffaa'), edge: '#fff' });

  add('norrsken', 'Norrsken', 'Natur', 'dark', '#041b2d', 88, '#2dffb5', 20, { pattern: `radial-gradient(ellipse at 20% 0%,rgba(30,255,160,.55),transparent 55%),radial-gradient(ellipse at 70% 10%,rgba(40,190,255,.45),transparent 50%),radial-gradient(ellipse at 90% 100%,rgba(170,70,255,.4),transparent 55%),${stars}`, edge: 'rgba(80,255,190,.45)' });
  add('galax', 'Galax', 'Natur', 'dark', '#0a0620', 92, '#b78cff', 20, { pattern: `${stars},radial-gradient(ellipse at 30% 80%,rgba(190,60,255,.45),transparent 55%),radial-gradient(ellipse at 75% 20%,rgba(50,100,255,.4),transparent 55%)`, edge: 'rgba(180,150,255,.4)' });
  add('hav', 'Djupa havet', 'Natur', 'dark', '#023a5c', 90, '#33e1d0', 24, { pattern: `${svg(80, 20, "<path d='M0 10Q20 0 40 10T80 10' fill='none' stroke='white' stroke-opacity='.16' stroke-width='2'/>")},${lin(180, 'rgba(60,200,230,.35)', 'rgba(0,10,40,.55)')}`, edge: 'rgba(120,220,240,.5)' });
  add('skog', 'Skogen', 'Natur', 'dark', '#10321e', 92, '#8fd14f', 18, { pattern: `${svg(40, 56, "<path d='M20 6L32 30H8ZM20 20L34 48H6Z' fill='black' fill-opacity='.2'/>")},${lin(180, 'rgba(150,210,120,.2)', 'transparent')}`, edge: 'rgba(160,220,110,.35)' });
  add('solned', 'Solnedgång', 'Natur', 'dark', '#43174d', 82, '#ff4d8d', 22, { pattern: lin(180, 'rgba(255,170,60,.55)', 'rgba(255,60,110,.4) 55%', 'rgba(60,20,110,.2)'), edge: 'rgba(255,180,120,.6)' });
  add('lava', 'Lava', 'Natur', 'dark', '#1a0502', 94, '#ff6a1a', 14, { pattern: `radial-gradient(ellipse at 15% 110%,rgba(255,90,0,.8),transparent 45%),radial-gradient(ellipse at 60% 120%,rgba(255,170,0,.6),transparent 40%),radial-gradient(ellipse at 88% 105%,rgba(230,30,0,.75),transparent 45%)`, edge: '#ff5a14', shine: glow('rgba(255,80,0,.45)') });
  add('is', 'Isblock', 'Natur', 'light', '#d8f2ff', 80, '#0099d6', 12, { pattern: `${lin(35, 'transparent 40%', 'rgba(255,255,255,.85) 41%', 'transparent 44%', 'transparent 68%', 'rgba(255,255,255,.7) 69%', 'transparent 74%')},${lin(180, '#ffffffaa', '#9fd8f566')}`, edge: '#fff', shine: 'inset 0 0 14px rgba(255,255,255,.9),0 5px 16px rgba(0,60,100,.3)' });
  add('sakura', 'Körsbärsblom', 'Natur', 'light', '#ffe9f0', 92, '#e8558a', 24, { pattern: svg(90, 60, "<g fill='#ff8fb5' fill-opacity='.45'><ellipse cx='18' cy='16' rx='7' ry='4' transform='rotate(30 18 16)'/><ellipse cx='62' cy='42' rx='6' ry='3.5' transform='rotate(-40 62 42)'/><ellipse cx='80' cy='10' rx='5' ry='3' transform='rotate(10 80 10)'/></g>"), edge: '#ffb7cf' });

  add('neon', 'Neon', 'Neon & spel', 'dark', '#03140f', 90, '#00f0c8', 16, { edge: '#00f0c8', shine: glow('rgba(0,240,200,.5)') });
  add('cyber', 'Cyberpunk', 'Neon & spel', 'dark', '#0d0614', 94, '#fcee0a', 2, { pattern: `${lin(115, 'rgba(252,238,10,.28) 0 8%', 'transparent 8% 90%', 'rgba(0,240,255,.35) 90%')},repeating-linear-gradient(180deg,rgba(255,255,255,.05) 0 1px,transparent 1px 4px)`, edge: '#fcee0a', shine: '4px 4px 0 #ff2a6d,-3px -3px 0 rgba(0,240,255,.7)', font: '"Bahnschrift","Segoe UI",sans-serif', tr: 0.06 });
  add('synth', 'Synthwave', 'Neon & spel', 'dark', '#1a0536', 92, '#ff2bd6', 14, { pattern: `${grid('rgba(255,43,214,.3)', 16)},${lin(180, 'rgba(20,0,60,0) 30%', 'rgba(255,60,140,.45)')}`, edge: '#ff2bd6', shine: glow('rgba(255,43,214,.45)'), ink: '#aef6ff' });
  add('vapor', 'Vaporwave', 'Neon & spel', 'light', '#ffc9ef', 92, '#7a4dff', 6, { pattern: `${grid('rgba(255,255,255,.65)', 14)},${lin(100, '#ff9de2aa', '#a5f3ffaa')}`, edge: '#7af0ff', shine: '5px 5px 0 rgba(122,77,255,.55)' });
  add('matrix', 'Matrix', 'Neon & spel', 'dark', '#000500', 94, '#00ff41', 4, { pattern: svg(36, 48, "<g fill='#00ff41' fill-opacity='.22' font-family='monospace' font-size='11'><text x='2' y='11'>1</text><text x='2' y='24'>0</text><text x='2' y='37'>1</text><text x='20' y='20'>0</text><text x='20' y='33'>1</text><text x='20' y='46'>0</text></g>"), edge: '#00a52a', font: mono, ink: '#4dff7a', tr: 0.08 });
  add('terminal', 'Terminal', 'Neon & spel', 'dark', '#101400', 96, '#ffb000', 3, { pattern: 'repeating-linear-gradient(180deg,rgba(255,176,0,.07) 0 1px,transparent 1px 3px)', edge: '#ffb000', font: mono, ink: '#ffc233', tr: 0.05 });
  add('pixel', '8-bitars', 'Neon & spel', 'dark', '#202060', 96, '#ffd800', 0, { pattern: 'conic-gradient(rgba(255,255,255,.07) 25%,transparent 0 50%,rgba(255,255,255,.07) 0 75%,transparent 0) 0 0/12px 12px', edge: '#fff', shine: '0 0 0 3px #000,6px 6px 0 3px rgba(0,0,0,.5)', font: mono, tr: 0 });
  add('gameboy', 'Handhållet grönt', 'Neon & spel', 'light', '#9bbc0f', 97, '#306230', 6, { pattern: dots('rgba(15,56,15,.25)', 4, 0.8), edge: '#0f380f', shine: 'inset 0 0 0 3px #8bac0f', font: mono, ink: '#0f380f', tr: 0.08 });

  add('retro95', 'Retro 95', 'Retrodator', 'light', '#c0c0c0', 100, '#000080', 0, { edge: '#404040', shine: 'inset 2px 2px 0 #fff,inset -2px -2px 0 #808080', font: 'Tahoma,"MS Sans Serif",sans-serif', ink: '#000', tr: 0 });
  add('lunabla', 'Blå 2001', 'Retrodator', 'dark', '#245edb', 97, '#3cae3c', 8, { pattern: lin(180, '#6ea8ff 0%', 'transparent 12%', 'transparent 85%', '#0a2f8f 100%'), edge: '#0f3fae', font: 'Tahoma,sans-serif' });
  add('workbench', 'Workbench 1.3', 'Retrodator', 'dark', '#0055aa', 100, '#ff8800', 0, { edge: '#fff', shine: 'inset 0 -3px 0 #ff8800', font: mono, tr: 0 });
  add('workbench3', 'Workbench 3', 'Retrodator', 'light', '#aaaaaa', 100, '#6688bb', 0, { edge: '#000', shine: 'inset 2px 2px 0 #fff,inset -2px -2px 0 #555', font: mono, ink: '#000', tr: 0 });
  add('c64', '64-blå', 'Retrodator', 'dark', '#40318d', 100, '#a59ae8', 0, { edge: '#7869c4', shine: '0 0 0 5px #7869c4', font: mono, ink: '#c9c0ff', tr: 0 });
  add('platina', 'Platina', 'Retrodator', 'light', '#dddddd', 98, '#5555aa', 4, { pattern: 'repeating-linear-gradient(180deg,rgba(255,255,255,.7) 0 1px,rgba(0,0,0,.07) 1px 2px)', edge: '#555', shine: 'inset 1px 1px 0 #fff,3px 3px 0 rgba(0,0,0,.35)', font: 'Geneva,Verdana,sans-serif', tr: 0.1 });

  add('tavla', 'Svarta tavlan', 'Klassrum', 'dark', '#1f4033', 97, '#ffe27a', 6, { pattern: `${dots('rgba(255,255,255,.1)', 11, 0.7)},radial-gradient(ellipse at 30% 40%,rgba(255,255,255,.12),transparent 60%)`, edge: '#9a6b3f', shine: '0 0 0 4px #9a6b3f,0 8px 20px rgba(0,0,0,.4)', font: '"Segoe Print","Comic Sans MS",cursive', ink: '#f4f6ee' });
  add('rutat', 'Rutat papper', 'Klassrum', 'light', '#fffef7', 97, '#2457d6', 6, { pattern: grid('rgba(60,120,220,.28)', 10), edge: '#9db7e8', font: '"Segoe Print","Comic Sans MS",cursive', ink: '#14245c' });
  add('ritning', 'Ritning', 'Klassrum', 'dark', '#12498c', 97, '#ffffff', 2, { pattern: `${grid('rgba(255,255,255,.2)', 40)},${grid('rgba(255,255,255,.08)', 8)}`, edge: '#cfe3ff', font: mono, tr: 0.06 });
  add('lapp', 'Gula lappar', 'Klassrum', 'light', '#ffec7a', 98, '#e0592a', 3, { pattern: lin(175, 'rgba(255,255,255,.4)', 'transparent 40%', 'rgba(180,130,0,.14)'), edge: '#e8cd3c', shine: '4px 7px 14px rgba(0,0,0,.35)', font: '"Segoe Print","Comic Sans MS",cursive', tr: 0.1 });
  add('regnbage', 'Regnbåge', 'Roliga', 'dark', '#222222', 60, '#ffffff', 24, { pattern: lin(90, 'rgba(255,40,60,.75)', 'rgba(255,150,0,.75)', 'rgba(240,210,0,.75)', 'rgba(40,190,80,.75)', 'rgba(0,140,255,.75)', 'rgba(140,70,230,.75)'), edge: '#fff' });
  add('godis', 'Godisbutik', 'Roliga', 'light', '#fff5f8', 96, '#ff3d7f', 30, { pattern: 'repeating-linear-gradient(45deg,rgba(255,70,130,.2) 0 10px,transparent 10px 20px,rgba(40,200,230,.2) 20px 30px,transparent 30px 40px)', edge: '#ff7aa8', shine: 'inset 0 3px 5px #fff,0 5px 0 #ff9fc0', tr: 0.5 });
  add('prickar', 'Prickigt', 'Roliga', 'dark', '#b91c5c', 96, '#ffe14d', 28, { pattern: dots('rgba(255,255,255,.24)', 18, 3.5), edge: '#fff', tr: 0.5 });
  add('serie', 'Serietidning', 'Roliga', 'light', '#fff3b0', 98, '#e3262f', 10, { pattern: dots('rgba(227,38,47,.28)', 7, 1.6), edge: '#111', shine: '0 0 0 2px #111,7px 7px 0 2px #111', font: '"Comic Sans MS","Segoe Print",cursive', ink: '#111' });
  add('ko', 'Kossan', 'Roliga', 'light', '#fbfbf6', 98, '#ff7f9e', 24, { pattern: svg(150, 70, "<g fill='#222' fill-opacity='.2'><path d='M5 8q22-14 33 5t-12 25q-28 4-21-30'/><path d='M82 36q30-16 42 8t-20 24q-34-4-22-32'/><path d='M120 2q14 0 12 14t-18 5z'/></g>"), edge: '#222' });
  add('jul', 'Jul', 'Högtider', 'dark', '#8e1522', 96, '#ffd34d', 18, { pattern: `${dots('rgba(255,255,255,.75)', 34, 1.8)},${dots('rgba(255,255,255,.35)', 19, 1)},${lin(180, 'rgba(10,90,40,.0) 50%', 'rgba(10,90,40,.75)')}`, edge: '#ffd34d' });
  add('halloween', 'Halloween', 'Högtider', 'dark', '#170a22', 95, '#ff7a00', 18, { pattern: `radial-gradient(circle at 90% 20%,rgba(255,220,140,.5),transparent 12%),${lin(0, 'rgba(255,110,0,.45)', 'transparent 60%')}`, edge: '#ff7a00', ink: '#ffd9a8' });
  add('midsommar', 'Midsommar', 'Högtider', 'light', '#f1f9e4', 96, '#2f8f3a', 22, { pattern: `${dots('rgba(255,90,130,.38)', 41, 3)},${dots('rgba(80,110,255,.32)', 29, 2.5)},${dots('rgba(255,200,0,.5)', 23, 2)}`, edge: '#69b34c' });

  add('tra', 'Ekträ', 'Material', 'dark', '#7a4a21', 98, '#ffc978', 12, { pattern: 'repeating-linear-gradient(178deg,rgba(50,22,4,.35) 0 2px,transparent 2px 7px,rgba(255,200,140,.14) 7px 9px,transparent 9px 17px),repeating-linear-gradient(183deg,rgba(50,22,4,.22) 0 1px,transparent 1px 23px)', edge: '#4a2a10', shine: 'inset 0 2px 1px rgba(255,220,170,.5),0 6px 16px rgba(0,0,0,.45)' });
  add('metall', 'Borstad metall', 'Material', 'light', '#b9bec6', 98, '#2c6bd8', 12, { pattern: `repeating-linear-gradient(90deg,rgba(255,255,255,.35) 0 1px,rgba(0,0,0,.08) 1px 2px,transparent 2px 4px),${lin(180, '#ffffff99', 'transparent 40%', '#00000022')}`, edge: '#6d737d' });
  add('kolfiber', 'Kolfiber', 'Material', 'dark', '#151515', 98, '#ff3b30', 10, { pattern: 'conic-gradient(#ffffff14 25%,#00000055 0 50%,#ffffff0a 0 75%,#00000033 0) 0 0/8px 8px', edge: '#555' });
  add('marmor', 'Marmor', 'Material', 'light', '#f1efec', 98, '#a98547', 14, { pattern: `${lin(63, 'transparent 31%', '#00000022 32%', 'transparent 34%', 'transparent 57%', '#00000018 58%', '#00000008 61%', 'transparent 63%')},${lin(155, 'transparent 40%', '#00000014 42%', 'transparent 46%')}`, edge: '#c9a864' });
  add('guld', 'Guld', 'Material', 'light', '#e6bc4f', 98, '#6b4a00', 16, { pattern: lin(115, '#fff3c4aa', 'transparent 25%', '#fff7d5cc 45%', 'transparent 60%', '#9c700088'), edge: '#8a6300', shine: 'inset 0 1px 2px #fff,0 6px 18px rgba(80,55,0,.5)', ink: '#2e1f00' });

  // ---- 100 nya teman: 10 skinn × 10 färgpaletter ----
  // Skinnen är inspirerade av macOS X (Aqua), Amiga Workbench, MagicWB och WBDock.
  const SKINS = [
    ['Aqua', 'Mac OS X', 14, (c) => ({ pattern: `${gloss(0.75, 0.3)},repeating-linear-gradient(180deg,rgba(255,255,255,.55) 0 1px,rgba(110,130,160,.12) 1px 3px)`, edge: 'rgba(120,135,160,.6)', shine: 'inset 0 1px 0 #fff,0 5px 16px rgba(0,0,0,.25)' })],
    ['Aqua Pill', 'Mac OS X', 22, (c) => ({ pattern: `${gloss(0.8, 0.35)}`, edge: 'rgba(255,255,255,.7)', shine: `inset 0 1px 0 #fff,0 6px 18px ${c}55` })],
    ['Workbench', 'Amiga', 0, (c) => ({ pattern: dots(`${c}33`, 4, 0.7), edge: '#000', shine: 'inset 2px 2px 0 #fff,inset -2px -2px 0 #555', font: mono, tr: 0 })],
    ['MagicWB', 'Amiga', 2, (c) => ({ pattern: grid(`${c}22`, 8), edge: '#000', shine: `inset 0 -3px 0 ${c}`, font: mono, tr: 0 })],
    ['WBDock', 'Amiga', 6, (c) => ({ pattern: 'repeating-linear-gradient(180deg,rgba(255,255,255,.14) 0 2px,transparent 2px 4px)', edge: '#222', shine: 'inset 1px 1px 0 rgba(255,255,255,.5),inset -1px -1px 0 rgba(0,0,0,.4)', font: mono, tr: 0 })],
    ['Glas', 'Mac OS X', 20, (c) => ({ pattern: gloss(0.22, 0.05), edge: 'rgba(255,255,255,.4)', shine: 'inset 0 1px 1px rgba(255,255,255,.6)' })],
    ['Neon', 'Modern', 16, (c) => ({ edge: c, shine: glow(`${c}80`) })],
    ['Pärlemor', 'Mac OS X', 20, (c) => ({ pattern: lin(120, 'rgba(255,255,255,.45)', 'rgba(255,200,255,.14)', 'rgba(180,240,255,.25)'), edge: 'rgba(255,255,255,.9)', shine: 'inset 0 1px 2px #fff' })],
    ['Metall', 'Modern', 10, (c) => ({ pattern: 'repeating-linear-gradient(90deg,rgba(255,255,255,.3) 0 1px,rgba(0,0,0,.07) 1px 2px,transparent 2px 4px)', edge: '#555', shine: 'inset 0 1px 0 rgba(255,255,255,.5)' })],
    ['Papper', 'Modern', 4, (c) => ({ pattern: dots(`${c}40`, 9, 1), edge: '#b8a98a', shine: 'none', font: 'Georgia,"Times New Roman",serif' })],
  ];
  // [namn, läge, färgton, täckning, accent]
  const PALETTES = [
    ['Blå', 'dark', '#16283f', 52, '#1583ff'],
    ['Grafit', 'dark', '#2a2d33', 88, '#9aa3ad'],
    ['Mint', 'light', '#e6f7f1', 90, '#14a37f'],
    ['Lavendel', 'light', '#efeaff', 90, '#7a4dff'],
    ['Persika', 'light', '#fff0e6', 92, '#ff7a3d'],
    ['Vulkan', 'dark', '#2a0d0d', 80, '#ff5a3c'],
    ['Skog', 'dark', '#0f2318', 84, '#4fd17a'],
    ['Hav', 'dark', '#062a3a', 84, '#2fd4e8'],
    ['Solros', 'light', '#fff8d6', 92, '#e0a100'],
    ['Rosé', 'light', '#fbe5ec', 92, '#d6336c'],
  ];
  const slug = (t) => t.toLowerCase().replace(/å/g, 'a').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e').replace(/ /g, '-');
  for (const [sk, group, radius, skin] of SKINS) {
    for (const [pn, mode, tint, tintOpacity, accent] of PALETTES) {
      add(`${slug(sk)}-${slug(pn)}`, `${sk} ${pn}`, group, mode, tint, tintOpacity, accent, radius, skin(accent));
    }
  }

  // ---- Lugnare teman: platta ytor, tunna linjer, inget glas eller glöd ----
  const CALM = [
    ['Matt', 'Modern', 8, (c) => ({ edge: 'rgba(0,0,0,.14)', shine: 'none' })],
    ['Kontor', 'Modern', 6, (c) => ({ edge: 'rgba(0,0,0,.18)', shine: 'inset 0 1px 0 rgba(255,255,255,.5)', font: '"Segoe UI",system-ui,sans-serif' })],
  ];
  const CALM_PAL = [
    ['Grafit', 'dark', '#2b2e33', 96, '#8ab4f8'],
    ['Mint', 'light', '#f1f7f5', 97, '#0f766e'],
    ['Lavendel', 'light', '#f4f2fb', 97, '#5b4bb5'],
    ['Persika', 'light', '#fdf4ef', 97, '#c2410c'],
    ['Skog', 'dark', '#18221c', 96, '#86c99b'],
    ['Hav', 'dark', '#15252e', 96, '#7fc8d9'],
  ];
  for (const [sk, group, radius, skin] of CALM) {
    for (const [pn, mode, tint, tintOpacity, accent] of CALM_PAL) {
      add(`${slug(sk)}-${slug(pn)}`, `${sk} ${pn}`, 'Lugna', mode, tint, tintOpacity, accent, radius, skin(accent));
    }
  }

  // ---- 500 nya teman: 50 stilar × 10 färgpaletter. Inspirerade av väder, vind och vatten, gamla och nya OS,
  // Amiga, Commodore, spelkonsoler, DICE och Benefactor. Mönstren är egna; inga loggor eller figurer kopieras. ----
  const W = 'Tahoma,"MS Sans Serif",sans-serif';
  const sans = '"Segoe UI",system-ui,sans-serif';
  const rain = 'repeating-linear-gradient(105deg,rgba(190,215,255,.22) 0 1px,transparent 1px 13px)';
  const waves = svg(60, 16, "<path d='M0 8Q15 0 30 8T60 8' fill='none' stroke='white' stroke-opacity='.22' stroke-width='2'/>");
  const hex = svg(28, 24, "<path d='M14 1L26 7V19L14 25L2 19V7Z' fill='none' stroke='white' stroke-opacity='.2'/>");
  const tri = svg(28, 24, "<path d='M14 2L26 22H2Z' fill='white' fill-opacity='.14'/>");
  const scan = 'repeating-linear-gradient(180deg,rgba(255,255,255,.07) 0 1px,transparent 1px 3px)';
  const checker = (c) => `conic-gradient(${c}22 25%,transparent 0 50%,${c}22 0 75%,transparent 0) 0 0/10px 10px`;
  const bricks = 'repeating-linear-gradient(0deg,rgba(0,0,0,.25) 0 2px,transparent 2px 10px),repeating-linear-gradient(90deg,rgba(0,0,0,.25) 0 2px,transparent 2px 20px)';
  const stripes = (a, b) => `repeating-linear-gradient(90deg,${a} 0 12px,${b} 12px 24px)`;
  // [id, namn, grupp, hörn, skinn(accent)]
  const FAM = [
    ['regn', 'Regn', 'Väder', 8, (c) => ({ pattern: rain, edge: 'rgba(200,220,255,.45)', shine: 'none' })],
    ['sno', 'Snö', 'Väder', 20, () => ({ pattern: dots('rgba(255,255,255,.9)', 20, 1.8), edge: 'rgba(255,255,255,.8)', shine: 'inset 0 1px 0 #fff' })],
    ['aska', 'Åska', 'Väder', 10, (c) => ({ pattern: 'radial-gradient(ellipse at 70% 0%,rgba(255,250,190,.5),transparent 45%)', edge: c, shine: glow(`${c}66`) })],
    ['dimma', 'Dimma', 'Väder', 14, () => ({ pattern: lin(180, 'rgba(255,255,255,.35)', 'rgba(255,255,255,.05) 45%', 'rgba(255,255,255,.3)'), edge: 'rgba(255,255,255,.4)', shine: 'none', tr: 0.12 })],
    ['solsken', 'Solsken', 'Väder', 18, () => ({ pattern: 'radial-gradient(circle at 85% -10%,rgba(255,215,90,.55),transparent 55%)', edge: 'rgba(255,200,80,.5)', shine: 'inset 0 1px 0 rgba(255,255,255,.6)' })],
    ['vind', 'Vind', 'Vind & vatten', 12, () => ({ pattern: 'repeating-linear-gradient(20deg,rgba(255,255,255,.16) 0 2px,transparent 2px 22px)', edge: 'rgba(255,255,255,.35)', shine: 'none' })],
    ['vattendroppar', 'Vattendroppar', 'Vind & vatten', 22, (c) => ({ pattern: dots(`${c}55`, 16, 2.2), edge: 'rgba(255,255,255,.5)', shine: `inset 0 1px 0 rgba(255,255,255,.7),0 4px 14px ${c}44` })],
    ['vagor', 'Vågor', 'Vind & vatten', 16, () => ({ pattern: `${waves} 0 0/60px 16px`, edge: 'rgba(255,255,255,.4)', shine: 'none' })],
    ['flod', 'Flod', 'Vind & vatten', 16, () => ({ pattern: lin(160, 'rgba(90,200,190,.35)', 'rgba(10,60,90,.2)'), edge: 'rgba(120,230,220,.5)', shine: 'inset 0 1px 0 rgba(255,255,255,.4)' })],
    ['tidvatten', 'Tidvatten', 'Vind & vatten', 6, () => ({ pattern: 'repeating-linear-gradient(180deg,rgba(255,255,255,.14) 0 2px,transparent 2px 9px)', edge: 'rgba(255,255,255,.3)', shine: 'none' })],
    ['win10', 'Windows 1.0', 'Gamla OS', 0, () => ({ pattern: grid('rgba(0,0,0,.12)', 8), edge: '#000', shine: 'inset 0 0 0 1px #000', font: mono, tr: 0 })],
    ['win31', 'Windows 3.1', 'Gamla OS', 0, () => ({ edge: '#808080', shine: 'inset 1px 1px 0 #fff,inset -1px -1px 0 #404040,inset 2px 2px 0 #dfdfdf,inset -2px -2px 0 #808080', font: W, tr: 0 })],
    ['win95', 'Windows 95', 'Gamla OS', 0, () => ({ pattern: lin(90, 'rgba(0,0,128,.3)', 'transparent 60%'), edge: '#404040', shine: 'inset 2px 2px 0 #fff,inset -2px -2px 0 #808080', font: W, tr: 0 })],
    ['win98', 'Windows 98', 'Gamla OS', 0, () => ({ pattern: lin(180, 'rgba(255,255,255,.18)', 'transparent 50%'), edge: '#606060', shine: 'inset 1px 1px 0 #fff,inset -1px -1px 0 #303030', font: W, tr: 0 })],
    ['winme', 'Windows Me', 'Gamla OS', 8, () => ({ pattern: gloss(0.4, 0.1), edge: 'rgba(255,255,255,.7)', shine: 'inset 0 1px 0 #fff,0 3px 8px rgba(0,0,0,.35)', font: 'Tahoma,sans-serif' })],
    ['mac8', 'Mac OS 8', 'Gamla OS', 4, () => ({ pattern: dots('rgba(0,0,0,.18)', 4, 0.6), edge: '#333', shine: 'inset 1px 1px 0 #fff,inset -1px -1px 0 #777', font: 'Chicago,Geneva,sans-serif', tr: 0 })],
    ['os2', 'OS/2 Warp', 'Gamla OS', 4, () => ({ pattern: lin(180, 'rgba(255,255,255,.4)', 'rgba(0,0,0,.12)'), edge: '#5a5a5a', shine: 'inset 0 1px 0 rgba(255,255,255,.7)', font: sans })],
    ['win11', 'Windows 11', 'Nya OS', 8, () => ({ pattern: lin(135, 'rgba(255,255,255,.14)', 'rgba(255,255,255,.02)'), edge: 'rgba(255,255,255,.14)', shine: '0 8px 24px rgba(0,0,0,.35)', font: sans, tr: 0.14 })],
    ['tahoe', 'macOS Tahoe', 'Nya OS', 22, () => ({ pattern: gloss(0.5, 0.12), edge: 'rgba(255,255,255,.55)', shine: 'inset 0 1px 1px rgba(255,255,255,.8),0 10px 30px rgba(0,0,0,.25)', font: sans })],
    ['material', 'Material You', 'Nya OS', 28, (c) => ({ pattern: lin(135, `${c}22`, 'transparent 60%'), edge: 'transparent', shine: 'none', font: sans })],
    ['ios26', 'iOS 26', 'Nya OS', 26, () => ({ pattern: gloss(0.6, 0.2), edge: 'rgba(255,255,255,.6)', shine: 'inset 0 0 0 1px rgba(255,255,255,.4),0 6px 20px rgba(0,0,0,.2)', font: sans })],
    ['chromeos', 'ChromeOS', 'Nya OS', 10, () => ({ pattern: 'none', edge: 'rgba(0,0,0,.12)', shine: '0 1px 3px rgba(0,0,0,.15)', font: sans, tr: 0.02 })],
    ['gnome', 'GNOME', 'Nya OS', 12, () => ({ pattern: 'none', edge: 'rgba(0,0,0,.25)', shine: 'inset 0 -1px 0 rgba(0,0,0,.25)', font: sans })],
    ['kde', 'KDE Breeze', 'Nya OS', 6, () => ({ pattern: lin(180, 'rgba(255,255,255,.08)', 'transparent'), edge: 'rgba(0,0,0,.3)', shine: 'inset 0 1px 0 rgba(255,255,255,.18)', font: sans })],
    ['yaru', 'Yaru', 'Nya OS', 14, () => ({ pattern: lin(180, 'rgba(255,140,40,.30)', 'transparent 40%'), edge: '#e95420', shine: 'inset 0 2px 0 #e95420', font: sans })],
    ['wb2', 'Workbench 2.0', 'Amiga', 0, (c) => ({ pattern: dots(`${c}22`, 4, 0.6), edge: '#000', shine: 'inset 2px 2px 0 #fff,inset -2px -2px 0 #888', font: mono, tr: 0 })],
    ['wb39', 'Workbench 3.9', 'Amiga', 0, () => ({ pattern: lin(180, 'rgba(255,255,255,.25)', 'transparent 35%'), edge: '#fff', shine: 'inset 0 0 0 1px #0a2a6a,inset 2px 2px 0 rgba(255,255,255,.6)', font: mono, tr: 0 })],
    ['amigaos4', 'AmigaOS 4', 'Amiga', 6, () => ({ pattern: lin(180, 'rgba(120,180,255,.35)', 'rgba(0,30,90,.2)'), edge: 'rgba(200,225,255,.6)', shine: 'inset 0 1px 0 rgba(255,255,255,.5)', font: sans })],
    ['morphos', 'MorphOS', 'Amiga', 2, () => ({ pattern: 'repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 6px)', edge: '#2a2a2a', shine: 'inset 0 0 0 1px #000', font: mono, tr: 0.04 })],
    ['aros', 'AROS', 'Amiga', 0, () => ({ pattern: lin(180, 'rgba(255,230,120,.35)', 'transparent 60%'), edge: '#000', shine: 'inset 2px 2px 0 #fff3a0,inset -2px -2px 0 #6b5a00', font: mono, tr: 0 })],
    ['c128', 'Commodore 128', 'Commodore', 0, () => ({ pattern: dots('rgba(255,255,255,.12)', 6, 0.8), edge: '#8a8aa8', shine: 'inset 0 0 0 2px #5a5a7a', font: mono, tr: 0 })],
    ['vic20', 'VIC-20', 'Commodore', 0, () => ({ pattern: checker('#000'), edge: '#000', shine: '0 0 0 3px #000', font: mono, ink: '#000', tr: 0 })],
    ['amiga500', 'Amiga 500', 'Commodore', 2, () => ({ pattern: lin(90, 'rgba(255,255,255,.22)', 'rgba(0,0,0,.14)'), edge: '#111', shine: 'inset 2px 2px 0 #fff,inset -2px -2px 0 #555', font: mono, tr: 0 })],
    ['pet', 'PET-grön', 'Commodore', 4, (c) => ({ pattern: scan, edge: '#00ff66', shine: glow('rgba(0,255,102,.35)'), font: mono, ink: '#7dffb0', tr: 0.03 })],
    ['nes', 'NES', 'Nintendo-inspirerade', 0, () => ({ pattern: bricks, edge: '#000', shine: 'inset 0 0 0 3px #000', font: mono, tr: 0 })],
    ['mario', 'Mario-blocken', 'Nintendo-inspirerade', 6, () => ({ pattern: stripes('rgba(230,30,40,.22)', 'rgba(30,90,220,.22)'), edge: '#ffd000', shine: '0 0 0 3px #e61e28,0 0 0 6px #1e5adc' })],
    ['hyrule', 'Hyrule', 'Nintendo-inspirerade', 8, () => ({ pattern: `${tri} 0 0/28px 24px`, edge: '#e6c24a', shine: 'inset 0 0 0 2px rgba(230,194,74,.5)' })],
    ['metroid', 'Metroid', 'Nintendo-inspirerade', 4, (c) => ({ pattern: `${hex} 0 0/28px 24px`, edge: c, shine: glow(`${c}66`), font: mono })],
    ['megadrive', 'Mega Drive', 'Sega-inspirerade', 0, () => ({ pattern: 'repeating-linear-gradient(0deg,rgba(255,255,255,.08) 0 6px,transparent 6px 12px)', edge: '#0a0a0a', shine: 'inset 0 -3px 0 rgba(0,160,255,.7)', font: sans, tr: 0 })],
    ['dreamcast', 'Dreamcast', 'Sega-inspirerade', 14, () => ({ pattern: lin(135, 'rgba(255,140,40,.45)', 'rgba(255,255,255,.15)'), edge: '#ff8c28', shine: 'inset 0 0 0 2px #fff', font: sans })],
    ['saturn', 'Saturn', 'Sega-inspirerade', 8, () => ({ pattern: grid('rgba(255,255,255,.12)', 14), edge: '#c8c8d4', shine: glow('rgba(160,160,255,.35)'), font: sans })],
    ['mastersys', 'Master System', 'Sega-inspirerade', 0, () => ({ pattern: 'repeating-linear-gradient(90deg,rgba(255,40,40,.18) 0 8px,transparent 8px 16px)', edge: '#b00000', shine: 'inset 0 0 0 2px #b00000', font: sans, tr: 0 })],
    ['bf', 'Battlefield', 'DICE-inspirerade', 2, () => ({ pattern: lin(115, 'rgba(255,130,0,.35) 0 8%', 'transparent 8% 90%', 'rgba(255,130,0,.25) 90%'), edge: '#ff8200', shine: 'inset 0 -2px 0 #ff8200', font: sans })],
    ['mirrorsedge', 'Mirror-vit', 'DICE-inspirerade', 0, () => ({ pattern: lin(90, 'rgba(255,255,255,.85)', 'rgba(255,255,255,.7)'), edge: '#e8212c', shine: 'inset 4px 0 0 #e8212c', ink: '#111', font: sans })],
    ['badcompany', 'Bad Company', 'DICE-inspirerade', 2, () => ({ pattern: lin(135, 'rgba(255,220,0,.18)', 'rgba(0,0,0,.22)'), edge: '#ffd400', shine: 'inset 0 0 0 1px rgba(255,212,0,.6)', font: sans })],
    ['frostbite', 'Frostbite', 'DICE-inspirerade', 10, () => ({ pattern: lin(160, 'rgba(180,230,255,.28)', 'transparent 60%'), edge: 'rgba(170,230,255,.6)', shine: glow('rgba(120,220,255,.35)'), font: sans })],
    ['hudhex', 'Hex-HUD', 'Benefactor-inspirerade', 4, (c) => ({ pattern: `${hex} 0 0/28px 24px`, edge: c, shine: glow(`${c}55`), font: mono })],
    ['scifipanel', 'Sci-fi-panel', 'Benefactor-inspirerade', 6, (c) => ({ pattern: 'repeating-linear-gradient(90deg,rgba(255,255,255,.06) 0 1px,transparent 1px 30px),linear-gradient(180deg,rgba(255,255,255,.12),transparent 40%)', edge: c, shine: 'inset 0 0 0 1px rgba(255,255,255,.1)', font: sans, tr: 0.05 })],
    ['disco', 'Disco', 'Reto', 12, () => ({ pattern: `${dots('rgba(255,255,255,.7)', 12, 1)},${lin(120, 'rgba(255,0,200,.25)', 'rgba(0,220,255,.25)', 'rgba(255,230,0,.2)')}`, edge: 'rgba(255,255,255,.6)', shine: glow('rgba(255,0,200,.35)') })],
    ['kassett', 'Kassettband', 'Reto', 4, () => ({ pattern: 'repeating-linear-gradient(180deg,rgba(0,0,0,.25) 0 3px,transparent 3px 6px),repeating-linear-gradient(90deg,rgba(255,255,255,.08) 0 1px,transparent 1px 9px)', edge: '#222', shine: 'inset 0 0 0 3px #d8cfb8', font: mono, tr: 0.04 })],
  ];
  // [namn, läge, färgton, täckning, accent]
  const STYLE_PAL = [
    ['Mörkt hav', 'dark', '#081c2e', 85, '#3ad0ff'],
    ['Askgrå', 'dark', '#1c1f24', 90, '#f5a623'],
    ['Mjölk', 'light', '#f7f4ea', 93, '#b5651d'],
    ['Rymd', 'dark', '#07071a', 92, '#ff5fd2'],
    ['Sand', 'light', '#f5ead6', 92, '#c2410c'],
    ['Kol', 'dark', '#101010', 94, '#e8e8e8'],
    ['Isblå', 'light', '#e3f1fb', 90, '#0a6fb5'],
    ['Lila natt', 'dark', '#1e0f33', 86, '#d19bff'],
    ['Olivgrön', 'dark', '#1d2414', 88, '#c6d96b'],
    ['Korall', 'light', '#fde9e1', 92, '#e8553c'],
  ];
  for (const [fid, fname, group, radius, skin] of FAM) {
    for (const [pn, mode, tint, tintOpacity, accent] of STYLE_PAL) {
      add(`${fid}-${slug(pn)}`, `${fname} ${pn}`, group, mode, tint, tintOpacity, accent, radius, skin(accent));
    }
  }

  window.THEMES = T;
  window.themePatch = (id) => { const { mode, tint, tintOpacity, accent, radius } = T[id]; return { theme: id, mode, tint, tintOpacity, accent, radius }; };
})();
