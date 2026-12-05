// Kör Windows-lagret mot en låtsas-DLL så att alla koffi-signaturer tolkas
const koffi = require('koffi'); const Module = require('module');
let n = 0;
const fake = { ...koffi, load: () => ({ func: (sig) => { koffi.proto(sig); n++; const f = () => 0; f.async = (...a) => a.at(-1)(); return f; } }), struct: koffi.struct, sizeof: koffi.sizeof };
const orig = Module._load;
Module._load = function (r, ...a) { return r === 'koffi' ? fake : orig.call(this, r, ...a); };
Object.defineProperty(process, 'platform', { value: 'win32' });
const w = require('../src/win.js');
w.listWindows(); w.foreground(); w.activate(1); w.reserve(1, 'top', { left: 0, top: 0, right: 10, bottom: 28 }); w.unreserve(1);
w.setTaskbarHidden(true); w.recycleInfo(); w.emptyRecycle(); w.mediaKey('play');
console.log('signaturer ok', n, 'APPBARDATA', koffi.sizeof('APPBARDATA'), 'SHQUERYRBINFO', koffi.sizeof('SHQUERYRBINFO'), 'MONITORINFO', koffi.sizeof('MONITORINFO'));
