// Regresi 2026-12-13: loop NOT <-> Delay (mode kotak) harus TERUS berputar.
// Bug nyata: controller mengirim level keluar selagi masih hold, balasan Gate
// masuk antrean, lalu hold ditutup tanpa memproses antrean -> loop mati.
import { createLegacyController } from './src/utils/nsiDelayLegacy.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const bar = { sprite: {}, paint(v) { this.v = v; }, show() {}, hide() {} };
const handle = { group: { add() {} }, setTint(t) { this.tint = t; } };
let level = false, ctl;
const setSignalOut = (v) => { level = v; ctl.signal(!level); };   // Gate NOT membalik
ctl = createLegacyController({ delayHandle: handle, bar, setSignalOut, getDelaySec: () => 0.2 });
ctl.signal(true);
const transisi = [];
let prev = level;
for (let i = 0; i < 400; i++) { ctl.update(0.05); if (level !== prev) { transisi.push(i); prev = level; } }
ok(transisi.length > 50, 'loop berputar terus (transisi ' + transisi.length + ' dalam 20 s simulasi)');
const jarak = transisi.slice(1).map((v, i) => v - transisi[i]);
ok(jarak.every(j => j === jarak[0]), 'periode tetap = durasi Delay (tiap ' + (jarak[0] * 0.05).toFixed(2) + ' s)');
ok(Math.abs(jarak[0] * 0.05 - 0.2) < 1e-9, 'periode = 0.2 s sesuai delaySec, dapat ' + (jarak[0] * 0.05));

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
