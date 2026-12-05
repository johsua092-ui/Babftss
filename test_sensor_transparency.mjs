// Regresi BAB 313 — aturan pemilik untuk TRANSPARANSI Sensor Block lewat tool
// Property: "dia hanyalah ngaruh efeknya bila user set transparansinya 0%
// berarti kelihatan dan juga 100% berarti invisible! nah diluar yang saya
// sebutkan itu maka tidak akan berpengaruh apapu kepada sensor block".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { attachSensorParts, applySensorScaleCompensation, updateSensorViewCues,
  setSensorTransparency, syncSensorTransparency, sensorTransparencyAllowed } from './src/utils/nsiSensor.js';

function makeSensor() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  m.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
  attachSensorParts(THREE, m, false);
  m.updateMatrixWorld(true);
  return m;
}
const kondisi = (s) => {
  const m = Array.isArray(s.material) ? s.material[0] : s.material;
  const g = s.userData.sensor.glass;
  return { tr: m.transparent, op: m.opacity, dw: m.depthWrite, nu: m.needsUpdate,
           gv: g.visible, gop: g.material.opacity, pct: s.userData.transparencyPct };
};
const terlihat = { tr: false, op: 1, dw: true, gv: true, gop: 1 };
const invisible = { tr: true, op: 0, dw: false, gv: false, gop: 0 };
const cek = (s, harapan, label) => {
  const k = kondisi(s);
  for (const [key, val] of Object.entries(harapan)) assert.equal(k[key], val, `${label}: ${key}`);
};

let n = 0;
const pass = (msg) => { n++; console.log('PASS ' + msg); };

// ── 1. REPRODUKSI aturan: nilai yang diizinkan ──────────────────────────────
for (const [pct, boleh] of [[0, true], [100, true], [1, false], [25, false], [50, false], [75, false], [99, false]]) {
  assert.equal(sensorTransparencyAllowed(pct), boleh, `nilai ${pct}% ${boleh ? 'boleh' : 'tidak boleh'} berpengaruh`);
}
pass('nilai yang berpengaruh hanya 0 dan 100 (7 nilai diperiksa)');

// ── 2. 100% = invisible total (rangka + kaca) ───────────────────────────────
{
  const s = makeSensor();
  cek(s, terlihat, 'awal');
  assert.equal(setSensorTransparency(s, 100), true, '100% diterapkan');
  cek(s, invisible, 'setelah 100%');
  assert.equal(s.visible, true, 'mesh tetap visible (loop memaksa visible=true; invisibility lewat material)');
  pass('100% = invisible: rangka opacity 0/transparent, kaca disembunyikan');
}

// ── 3. 0% = kelihatan penuh (dari invisible) ────────────────────────────────
{
  const s = makeSensor();
  setSensorTransparency(s, 100);
  assert.equal(setSensorTransparency(s, 0), true, '0% diterapkan');
  cek(s, { ...terlihat, pct: 0 }, 'setelah 0%');
  pass('0% = kelihatan: rangka opacity 1 solid, kaca tampil lagi');
}

// ── 4. Nilai lain TIDAK berpengaruh apa pun ─────────────────────────────────
{
  const s = makeSensor();
  const sebelum = kondisi(s);
  for (const pct of [1, 25, 50, 75, 99]) {
    assert.equal(setSensorTransparency(s, pct), false, `${pct}% ditolak`);
  }
  assert.deepEqual(kondisi(s), sebelum, 'Sensor kelihatan: material/kaca/userData tidak berubah');
  assert.equal(s.userData.transparencyPct, undefined, 'nilai lain tidak disimpan');
  // Sensor yang sedang invisible: nilai lain pun tidak mengubahnya
  setSensorTransparency(s, 100);
  const inv = kondisi(s);
  assert.equal(setSensorTransparency(s, 50), false, '50% pada Sensor invisible ditolak');
  assert.deepEqual(kondisi(s), inv, 'Sensor invisible: tetap invisible');
  pass('1–99% tidak mengubah apa pun (Sensor kelihatan maupun invisible)');
}

// ── 5. Sinkronisasi tiap frame: kaca/material dibuat ulang (restore/clone) ──
{
  const s = makeSensor();
  setSensorTransparency(s, 100);
  attachSensorParts(THREE, s, false);           // jalur restore: kaca baru, tampil
  assert.equal(s.userData.sensor.glass.visible, true, 'kaca baru memang tampil sebelum sync');
  assert.equal(syncSensorTransparency(s), true, 'sync menegakkan kembali');
  cek(s, invisible, 'setelah sync');
  assert.equal(syncSensorTransparency(s), false, 'sync kedua = no-op');
  s.scale.set(1, 2, 1); s.updateMatrixWorld(true);
  applySensorScaleCompensation(THREE, s);       // rebuild geometri (bab 309)
  updateSensorViewCues(THREE, s, new THREE.Vector3(3, 3, 5));
  cek(s, invisible, 'setelah scale + view cue');
  pass('sync tiap frame menegakkan invisible setelah rebuild; scale/view-cue tidak memunculkan lagi');
}

// ── 6. Sensor tanpa transparansi: sync tidak menyentuh material ─────────────
{
  const s = makeSensor();
  const m = s.material;
  const vSebelum = m.version;                     // Material.version naik tiap needsUpdate = true
  const sebelum = kondisi(s);
  assert.equal(syncSensorTransparency(s), false, 'no-op');
  assert.equal(m.version, vSebelum, 'material tidak di-recompile tiap frame');
  assert.deepEqual(kondisi(s), sebelum, 'tidak ada perubahan');
  pass('Sensor biasa: sync no-op (tanpa recompile tiap frame)');
}

// ── 7. Block biasa tidak tersentuh helper Sensor ────────────────────────────
{
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  b.userData = { blockSlug: 'wood_block', isBlock: true };
  assert.equal(setSensorTransparency(b, 100), false, 'bukan Sensor → ditolak');
  assert.equal(syncSensorTransparency(b), false, 'bukan Sensor → no-op');
  assert.equal(b.material.opacity, 1, 'material block biasa utuh');
  pass('block biasa tidak tersentuh (jalur lamanya tetap di applyTransparency)');
}

// ── 8. Perekat sumber: simulator memakai helper ini ─────────────────────────
{
  const jsx = readFileSync(new URL('./src/pages/BlockSimulator3D.jsx', import.meta.url), 'utf8');
  const a = jsx.indexOf('const applyTransparency = (block, pct) => {');
  assert.ok(a > 0, 'applyTransparency ditemukan');
  const iUmum = jsx.indexOf('applyBlockTransparency(block, p);', a);       // jalur block biasa (bab 317: lewat helper)
  const body = jsx.slice(a, iUmum);                                          // kode sebelum jalur biasa
  const iSensor = body.indexOf('block.userData.isSensor');
  assert.ok(iUmum > a, 'jalur block biasa ditemukan setelah awal fungsi');
  assert.ok(iSensor > 0, 'applyTransparency punya cabang Sensor');
  assert.ok(body.includes('setSensorTransparency('), 'cabang Sensor memanggil setSensorTransparency');
  assert.ok(body.includes('return;'), 'cabang Sensor kembali lebih dulu (tidak jatuh ke jalur block biasa)');
  assert.ok(jsx.includes('syncSensorTransparency(_sv)'), 'loop animasi memanggil syncSensorTransparency per Sensor');
  assert.ok(jsx.includes('syncSensorOutlineMode(_sv)'), 'loop memasang ulang outline saat Sensor berubah terlihat/invisible (bab 316)');
  assert.equal(jsx.includes('block.userData.transparencyPct = p;'), false, 'bab 317: data transparansi hanya ditulis helper (tidak ada salinan rumus)');
  pass('perekat sumber: cabang Sensor lebih dulu + kembali; loop memanggil sync');
}

console.log(`${n} PASS, 0 FAIL`);
