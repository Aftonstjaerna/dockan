'use strict';
module.exports = {
  theme: 'glas', mode: 'dark', tint: '#16283f', tintOpacity: 62, accent: '#1583ff', radius: 20, prevTheme: 'glas',
  trayPlace: 'menubar', trayHidden: [],
  iconSize: 46, magnify: true, magnifyScale: 1.5, autohide: false, reserveDock: false, showRunning: true,
  menubar: true, reserveMenubar: true, hideTaskbar: false, hideOnFullscreen: true, animation: 'genie', autostart: false,
  menu: { music: true, system: true, battery: true, weather: true, mode: true, control: true, clock: true },
  widgets: [
    { id: 'launcher', on: true }, { id: 'apps', on: true }, { id: 'music', on: true }, { id: 'calendar', on: true },
    { id: 'weather', on: true }, { id: 'system', on: true }, { id: 'pomodoro', on: true }, { id: 'tasks', on: true },
    { id: 'notes', on: false }, { id: 'downloads', on: true }, { id: 'trash', on: true }, { id: 'tray', on: true },
    { id: 'net', on: false }, { id: 'internet', on: false }, { id: 'disk', on: false }, { id: 'battery', on: false }, { id: 'volume', on: false }, { id: 'clock', on: false }, { id: 'week', on: false }, { id: 'countdown', on: false }, { id: 'worldclock', on: false }, { id: 'timer', on: false }, { id: 'stopwatch', on: false }, { id: 'calculator', on: false }, { id: 'clipboard', on: false }, { id: 'sun', on: false }, { id: 'moon', on: false }, { id: 'news', on: false }, { id: 'rates', on: false }, { id: 'links', on: false }, { id: 'folders', on: false }, { id: 'screenshot', on: false }, { id: 'emoji', on: false }, { id: 'power', on: false }, { id: 'dice', on: false }, { id: 'picker', on: false },
  ],
  pinned: null, startPins: null, startRecent: true,
  winKey: true, ctrlSpace: true,
  sysShow: { cpu: true, ram: true, net: true, ping: false, disk: false, battery: false },
  countdown: { name: 'Julafton', date: '' }, worldZones: ['America/New_York', 'Europe/London', 'Asia/Tokyo'],
  names: '', timerMin: 10, newsUrl: 'https://www.svt.se/nyheter/rss.xml',
  links: [{ name: 'Gmail', url: 'https://mail.google.com' }, { name: 'Drive', url: 'https://drive.google.com' }, { name: 'Kalender', url: 'https://calendar.google.com' }, { name: 'Classroom', url: 'https://classroom.google.com' }],
  calendars: [], calendarRefresh: 15,
  city: 'Uddevalla', units: 'C',
  focusMin: 25, breakMin: 5,
  tasks: [], notes: '',
};
