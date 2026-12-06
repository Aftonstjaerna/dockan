'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const calls = ['init', 'setConfig', 'icon', 'apps', 'launch', 'pickApp', 'window', 'media', 'downloads', 'openDownload', 'openFolder', 'reveal',
  'emptyTrash', 'settings', 'winSettings', 'lock', 'quit', 'refresh', 'exportConfig', 'importConfig', 'resetConfig', 'trayClick', 'quickSettings',
  'recent', 'openRecent', 'power', 'restore', 'keys', 'openUrl', 'news', 'rates', 'clipCopy', 'clipClear', 'refreshStats', 'klicklogg'];
const events = ['config', 'windows', 'system', 'weather', 'calendar', 'media', 'trash', 'blur', 'page', 'tray',
  'launcher', 'apps', 'net', 'online', 'disks', 'clipboard'];
const api = Object.fromEntries(calls.map((c) => [c, (arg) => ipcRenderer.invoke(c, arg)]));
api.on = (name, fn) => { if (events.includes(name)) ipcRenderer.on(name, (e, d) => fn(d)); };
api.shape = (rects) => ipcRenderer.send('shape', rects);
api.focus = (on) => ipcRenderer.send('focus', !!on);
contextBridge.exposeInMainWorld('dockan', api);
