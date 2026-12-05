'use strict';
window.WIDGETS = {
  launcher: ['Appbibliotek', 'Alla program med sökruta'], apps: ['Program', 'Fästa och öppna program'],
  music: ['Musik', 'Det som spelas, med knappar'], calendar: ['Kalender', 'Dagens datum och nästa händelse'],
  weather: ['Väder', 'Temperatur och prognos'], system: ['Prestanda', 'Processor och minne'],
  tray: ['Ikoner vid klockan', 'Visas här när meddelandefältet är valt för dockan'],
  pomodoro: ['Fokustimer', 'Arbetspass och paus'], tasks: ['Att göra', 'En enkel lista'],
  notes: ['Anteckningar', 'Snabb anteckningslapp'], downloads: ['Hämtade filer', 'De senaste filerna'], trash: ['Papperskorgen', 'Öppna eller töm'],
  net: ['Nätverkstrafik', 'Hastighet in och ut'], internet: ['Internet', 'Uppkoppling och svarstid'], disk: ['Lagring', 'Ledigt utrymme på diskarna'],
  battery: ['Batteri', 'Laddningsnivå'], volume: ['Volym', 'Sänk, tysta och höj'], clock: ['Analog klocka', 'Urtavla med sekundvisare'],
  week: ['Veckonummer', 'Aktuell vecka och kommande'], countdown: ['Nedräkning', 'Dagar kvar till ett datum, t.ex. ett lov'],
  worldclock: ['Världsklocka', 'Tiden i andra städer'], timer: ['Timer', 'Räknar ner minuter och säger till'], stopwatch: ['Tidtagarur', 'Med varvtider'],
  calculator: ['Miniräknare', 'Skriv hela uttrycket'], clipboard: ['Urklipp', 'Historik över kopierad text (sparas inte)'],
  sun: ['Sol upp och ner', 'För din ort'], moon: ['Månfas', 'Hur månen ser ut i kväll'], news: ['Nyheter', 'Rubriker från ett RSS-flöde'],
  rates: ['Valutakurser', 'Kronan mot euro, dollar med flera'], links: ['Snabblänkar', 'Dina webbsidor'], folders: ['Mappar', 'Dokument, bilder med mera'],
  screenshot: ['Skärmklipp', 'Öppnar Windows skärmklippverktyg'], emoji: ['Emojis', 'Öppnar Windows emojipanel'], power: ['Av/på', 'Lås, strömspar, starta om, stäng av'],
  dice: ['Tärning', 'En till fyra, 6–20 sidor'], picker: ['Slumpa namn', 'Drar ett namn ur din lista'],
};
window.icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${window.ICONS[name] || ''}</svg>`;
window.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
window.applyTheme = (c) => {
  const hex = /^#[0-9a-f]{6}$/i;
  const tint = hex.test(c.tint) ? c.tint : '#16283f';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
  const s = document.documentElement.style;
  s.setProperty('--accent', hex.test(c.accent) ? c.accent : '#1583ff');
  s.setProperty('--surface', `rgba(${r},${g},${b},${Number(c.tintOpacity) / 100})`);
  s.setProperty('--surface-solid', `rgba(${r},${g},${b},.97)`);
  s.setProperty('--opaque', `rgb(${r},${g},${b})`);
  s.setProperty('--veil', `rgba(${r},${g},${b},.72)`);
  s.setProperty('--radius', Number(c.radius) + 'px');
  s.setProperty('--size', Number(c.iconSize) + 'px');
  // temats skinn (bara i dockfönstret)
  if (document.getElementById('dock')) {
    const skin = window.THEMES[c.theme]?.skin || {};
    const set = (name, v) => (v === undefined ? s.removeProperty(name) : s.setProperty(name, v));
    set('--pattern', skin.pattern); set('--edge', skin.edge); set('--shine', skin.shine);
    set('--font', skin.font); set('--tr', skin.tr);
    if (skin.ink) document.body.style.setProperty('--text', skin.ink); else document.body.style.removeProperty('--text');
  }
  document.body.classList.toggle('light', c.mode === 'light');
};
window.fmtSize = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' kB').replace('.', ',');
window.weatherInfo = (code, day = 1) => {
  if (code === 0) return [day ? 'sun' : 'moon', 'Klart'];
  if (code <= 2) return [day ? 'cloud-sun' : 'cloud', 'Halvklart'];
  if (code === 3) return ['cloud', 'Mulet'];
  if (code <= 48) return ['cloud-fog', 'Dimma'];
  if (code <= 57) return ['cloud-drizzle', 'Duggregn'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['cloud-rain', 'Regn'];
  if (code <= 86) return ['cloud-snow', 'Snö'];
  return ['cloud-lightning', 'Åska'];
};
