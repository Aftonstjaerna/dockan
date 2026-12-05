// pin() ska flytta tillbaka ett fönster som knuffats ner, och annars låta det vara
const koffi = require('koffi'); const Module = require('module'); const assert = require('assert');
let rect = { left: 0, top: 28, right: 2560, bottom: 1467 }; const moves = [];
const fake = { ...koffi, struct: koffi.struct, sizeof: koffi.sizeof, load: () => ({ func: (sig) => {
  koffi.proto(sig);
  if (sig.includes(' GetWindowRect(')) return (h, r) => (Object.assign(r, rect), 1);
  if (sig.includes(' SetWindowPos(')) return (h, a, x, y, cx, cy) => { moves.push([x, y, cx, cy]); rect = { left: x, top: y, right: x + cx, bottom: y + cy }; return 1; };
  return () => 0; } }) };
const orig = Module._load; Module._load = function (r, ...a) { return r === 'koffi' ? fake : orig.call(this, r, ...a); };
Object.defineProperty(process, 'platform', { value: 'win32' });
const w = require('../src/win.js');
w.pin(1, 0, 0, 2560, 1439); w.pin(1, 0, 0, 2560, 1439);
assert.deepStrictEqual(moves, [[0, 0, 2560, 1439]]); console.log('pin ok');
