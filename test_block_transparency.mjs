// Regresi BAB 317 — laporan pemilik: "ketika saya invisiblekan si sensor blocknya,
// lalu saya coba clone, hasilnya memang tergandakan tapi hasil yang telah tergandakan
// itu malah jadi invisiblenya 0% ... dan itu berlaku juga bagi mirror".
// Akar: transparansi = DATA (userData.transparencyPct) + TAMPILAN (material). Hanya
// panel Property yang menulis keduanya; jalur yang membangun mesh BARU dari block
// lama (clone, mirror, seleksi kotak, undo/redo) tidak pernah membawanya.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { attachSensorParts, setSensorTransparency, syncSensorTransparency } from './src/utils/nsiSensor.js';
import { applyBlockTransparency, blockTransparencyPct, carryBlockTransparency } from './src/utils/blockTransparency.js';

const matUtama = (b) => (Array.isArray(b.material) ? b.material[0] : b.material);
const kaca = (b) => b.userData.sensor.glass;
const keadaan = (b) => ({ pct: b.userData.transparencyPct === undefined ? null : b.userData.transparencyPct,
  op: matUtama(b).opacity, tr: matUtama(b).transparent, dw: matUtama(b).depthWrite,
  kaca: b.userData.sensor ? kaca(b).visible : null });

function blockBiasa() {
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  b.userData = { blockSlug: 'wood_block', isBlock: true };
  return b;
}
function sensor() {
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  b.userData = { blockSlug: 'sensor_block', anchored: true };
  attachSensorParts(THREE, b, false);
  return b;
}
/** Duplikat persis urutan jalur clone/mirror di simulator: geometry.clone +
 *  material.clone + userData tangan + attachSensorParts (CLONE_PART_BUILDERS). */
function duplikatSepertiSimulator(src) {
  const dst = new THREE.Mesh(src.geometry.clone(), matUtama(src).clone());
  dst.userData = { isBlock: true, blockSlug: src.userData.blockSlug || null };
  if (src.userData.isSensor) attachSensorParts(THREE, dst, false);   // = attachClonedNsiParts (hanya NSI terdaftar)
  return dst;
}
/** Mesh yang dibangun ulang restoreState: material BARU (opacity 1) + bagian NSI baru. */
function rebuildSepertiRestore(src) {
  const dst = new THREE.Mesh(src.geometry, new THREE.MeshStandardMaterial());
  dst.userData = { isBlock: true, blockSlug: src.userData.blockSlug || null };
  if (src.userData.blockSlug === 'sensor_block') attachSensorParts(THREE, dst, false);
  return dst;
}

const INVISIBLE = { pct: 100, op: 0, tr: true, dw: false, kaca: false };
const TERLIHAT = { pct: 0, op: 1, tr: false, dw: true, kaca: true };
const cek = (b, harapan, label) => {
  const k = keadaan(b);
  for (const [key, val] of Object.entries(harapan)) assert.equal(k[key], val, `${label}: ${key}`);
};

let n = 0;
const pass = (msg) => { n++; console.log('PASS ' + msg); };

// ── 1. Membaca data transparansi ──────────────────────────────────────────────
{
  const b = blockBiasa();
  assert.equal(blockTransparencyPct(b), null, 'belum pernah diatur → null');
  applyBlockTransparency(b, 50);
  assert.equal(blockTransparencyPct(b), 50, 'nilai tersimpan');
  b.userData.transparencyPct = 140;
  assert.equal(blockTransparencyPct(b), 100, 'dibatasi 0..100');
  b.userData.transparencyPct = -3;
  assert.equal(blockTransparencyPct(b), 0, 'dibatasi 0..100 (bawah)');
  b.userData.transparencyPct = 'abc';
  assert.equal(blockTransparencyPct(b), null, 'nilai rusak → null');
  pass('data transparansi dibaca: null bila belum diatur, dibatasi 0..100');
}

// ── 2. Menulis transparansi block biasa: data + material selalu bersama ───────
{
  const b = blockBiasa();
  assert.equal(applyBlockTransparency(b, 50), true, 'diterapkan');
  cek(b, { pct: 50, op: 0.5, tr: true, dw: false }, '50%');
  applyBlockTransparency(b, 0);
  cek(b, { pct: 0, op: 1, tr: false, dw: true }, '0%');
  applyBlockTransparency(b, 100);
  cek(b, { pct: 100, op: 0, tr: true, dw: false }, '100%');
  pass('block biasa: data dan material ditulis bersama (50% → opacity 0,5; 0% → solid)');
}

// ── 3. Sensor: aturan bab 313 tetap (hanya 0 dan 100) ─────────────────────────
{
  const s = sensor();
  assert.equal(applyBlockTransparency(s, 100), true, '100% diterapkan');
  cek(s, INVISIBLE, 'setelah 100%');
  assert.equal(applyBlockTransparency(s, 50), false, '50% ditolak');
  cek(s, INVISIBLE, 'tetap invisible setelah nilai lain');
  assert.equal(applyBlockTransparency(s, 0), true, '0% diterapkan');
  cek(s, TERLIHAT, 'setelah 0%');
  pass('Sensor: hanya 0/100 yang berpengaruh; nilai lain tidak mengubah apa pun');
}

// ── 4. REPRODUKSI: duplikat Sensor invisible tanpa dibawa → TERLIHAT (bug) ─────
{
  const src = sensor();
  applyBlockTransparency(src, 100);
  const dst = duplikatSepertiSimulator(src);
  syncSensorTransparency(dst);                 // apa yang dilakukan loop animasi tiap frame
  cek(dst, { pct: null, op: 1, kaca: true }, 'duplikat tanpa carry');
  pass('KONTROL: duplikat tanpa carry memang terlihat (pct kosong, kaca tampil) — uji ini bisa membedakan');
}

// ── 5. CLONE/MIRROR: Sensor invisible → duplikat tetap invisible ──────────────
{
  const src = sensor();
  applyBlockTransparency(src, 100);
  const clone = duplikatSepertiSimulator(src);
  assert.equal(carryBlockTransparency(src, clone), true, 'transparansi dibawa');
  cek(clone, INVISIBLE, 'clone');
  const cermin = duplikatSepertiSimulator(src);
  cermin.scale.x = -1;                         // mirror: scale sumbu cermin negatif
  carryBlockTransparency(src, cermin);
  cek(cermin, INVISIBLE, 'mirror');
  assert.equal(syncSensorTransparency(clone), false, 'loop animasi tidak perlu mengubah apa pun');
  assert.equal(syncSensorTransparency(cermin), false, 'loop animasi tidak perlu mengubah apa pun');
  // duplikat tetap bisa diatur seperti Sensor biasa
  setSensorTransparency(clone, 0);
  cek(clone, TERLIHAT, 'clone dikembalikan ke 0%');
  pass('clone & mirror Sensor invisible: pct 100, rangka opacity 0, kaca tersembunyi');
}

// ── 6. CLONE/MIRROR block biasa: data ikut (panel Property tidak berbohong) ──
{
  const src = blockBiasa();
  applyBlockTransparency(src, 50);
  const clone = duplikatSepertiSimulator(src);
  carryBlockTransparency(src, clone);
  cek(clone, { pct: 50, op: 0.5, tr: true, dw: false }, 'clone wood');
  const cermin = duplikatSepertiSimulator(src);
  cermin.scale.x = -1;
  carryBlockTransparency(src, cermin);
  cek(cermin, { pct: 50, op: 0.5, tr: true, dw: false }, 'mirror wood');
  pass('clone & mirror block biasa 50%: pct 50 DAN opacity 0,5');
}

// ── 7. Rantai 3 generasi (clone dari clone dari clone) ───────────────────────
{
  const a = sensor(); applyBlockTransparency(a, 100);
  const b = duplikatSepertiSimulator(a); carryBlockTransparency(a, b);
  const c = duplikatSepertiSimulator(b); carryBlockTransparency(b, c);
  const d = duplikatSepertiSimulator(c); carryBlockTransparency(c, d);
  for (const [nama, s] of [['gen-2', b], ['gen-3', c], ['gen-4', d]]) cek(s, INVISIBLE, nama);
  const w0 = blockBiasa(); applyBlockTransparency(w0, 50);
  const w1 = duplikatSepertiSimulator(w0); carryBlockTransparency(w0, w1);
  const w2 = duplikatSepertiSimulator(w1); carryBlockTransparency(w1, w2);
  cek(w2, { pct: 50, op: 0.5 }, 'wood gen-3');
  pass('rantai 3 generasi: Sensor tetap invisible, wood tetap 50%');
}

// ── 8. Sumber tanpa transparansi: carry = tidak mengubah apa pun ─────────────
{
  const src = sensor();                        // Sensor biasa (terlihat, pct belum diatur)
  const dst = duplikatSepertiSimulator(src);
  assert.equal(carryBlockTransparency(src, dst), false, 'tidak ada yang dibawa');
  assert.equal(dst.userData.transparencyPct, undefined, 'data tetap kosong');
  cek(dst, { op: 1, kaca: true }, 'duplikat Sensor biasa');
  const w = blockBiasa(); const wd = duplikatSepertiSimulator(w);
  assert.equal(carryBlockTransparency(w, wd), false, 'wood tanpa transparansi');
  assert.equal(carryBlockTransparency(null, wd), false, 'sumber kosong ditolak');
  pass('sumber tanpa transparansi: duplikat tidak disentuh');
}

// ── 9. UNDO/REDO: nilai snapshot → mesh yang dibangun ulang ──────────────────
{
  const src = sensor(); applyBlockTransparency(src, 100);
  const tersimpan = blockTransparencyPct(src);              // field snapshotState
  const tanpa = rebuildSepertiRestore(src);                 // perilaku lama: tidak diterapkan
  syncSensorTransparency(tanpa);
  cek(tanpa, { pct: null, op: 1, kaca: true }, 'restore tanpa transparansi (perilaku lama)');
  const pulih = rebuildSepertiRestore(src);
  applyBlockTransparency(pulih, tersimpan);
  cek(pulih, INVISIBLE, 'Sensor setelah restore');
  assert.equal(blockTransparencyPct(pulih), 100, 'data ikut kembali (snapshot berikutnya benar)');

  const w = blockBiasa(); applyBlockTransparency(w, 50);
  const wp = rebuildSepertiRestore(w);
  assert.equal(matUtama(wp).opacity, 1, 'material baru restore = opacity 1');
  applyBlockTransparency(wp, blockTransparencyPct(w));
  cek(wp, { pct: 50, op: 0.5, tr: true, dw: false }, 'wood setelah restore');

  const biasa = blockBiasa();                               // tanpa transparansi → snapshot null
  const bp = rebuildSepertiRestore(biasa);
  assert.equal(blockTransparencyPct(biasa), null, 'null pada snapshot');
  assert.equal(applyBlockTransparency(bp, 0) && true, true, '0% = solid');
  cek(bp, { pct: 0, op: 1, tr: false, dw: true }, 'block biasa tetap terlihat');
  pass('undo/redo: Sensor invisible & wood 50% pulih utuh pada mesh yang dibangun ulang');
}

// ── 10. PEREKAT SUMBER: semua jalur di simulator memanggil helper yang sama ──
{
  const jsx = readFileSync(new URL('./src/pages/BlockSimulator3D.jsx', import.meta.url), 'utf8');
  const hitung = (s) => jsx.split(s).length - 1;
  // (a) jalur penggandaan: carry SETELAH bagian NSI dibangun (isSensor sudah ada)
  //     dan SEBELUM block masuk scene.
  const jalur = [
    ['ghost otomatis (pindah alat)', 'attachClonedNsiParts(THREE, sourceBlock, ghost);', 'carryBlockTransparency(sourceBlock, ghost);', 'scene.add(ghost);'],
    ['seleksi kotak (multi)', 'attachClonedNsiParts(THREE, src, dup);', 'carryBlockTransparency(src, dup);', 'scene.add(dup);'],
    ['klik Clone', 'attachClonedNsiParts(THREE, source, ghost);', 'carryBlockTransparency(source, ghost);', 'scene.add(ghost);'],
    ['klik Mirror', 'attachClonedNsiParts(THREE, source, mirrorMesh);', 'carryBlockTransparency(source, mirrorMesh);', 'scene.add(mirrorMesh);'],
  ];
  for (const [nama, depan, sisip, belakang] of jalur) {
    const a = jsx.indexOf(depan);
    assert.ok(a > 0, `${nama}: attachClonedNsiParts ditemukan`);
    const b = jsx.indexOf(sisip, a);
    assert.ok(b > a, `${nama}: carryBlockTransparency dipanggil setelah bagian NSI dibangun`);
    const c = jsx.indexOf(belakang, b);
    assert.ok(c > b && c - b < 2500 && b - a < 2500, `${nama}: carry berada sebelum block masuk scene`);
  }
  assert.equal(hitung('carryBlockTransparency('), 5, '5 jalur penggandaan: auto, multi, klik Clone, klik Mirror, Symmetry');
  const iSym = jsx.indexOf('const createMirrorMesh = (source, axis) =>');
  const iSymEnd = jsx.indexOf('};', iSym) + 2;
  const sym = jsx.slice(iSym, iSymEnd);
  assert.ok(iSym > 0 && sym.includes('source.material.clone()') && sym.includes('m.userData.isBlock = true'), 'Symmetry membangun mirror dari sumber block');
  assert.ok(sym.includes('carryBlockTransparency(source, m);'), 'Symmetry membawa data dan tampilan transparansi sumber');
  // (b) undo/redo
  const iSnap = jsx.indexOf('const snapshotState = () => {');
  const iField = jsx.indexOf('const transparencyPct = blockTransparencyPct(b);', iSnap);
  const iRest = jsx.indexOf('const restoreState = (snap) => {');
  assert.ok(iSnap > 0 && iField > iSnap && iField < iRest, 'snapshotState menyimpan transparansi');
  assert.ok(jsx.slice(iField, iRest).includes('transparencyPct, // bab 317'), 'field transparencyPct masuk ke objek snapshot');
  const r = jsx.indexOf('applyBlockTransparency(block, s.transparencyPct)');
  assert.ok(r > 0, 'restoreState menerapkan transparansi');
  const iSensorRestore = jsx.indexOf('attachSensorParts(THREE, block, s.sensorOn === true)');
  const iAddRestore = jsx.indexOf('scene.add(block);', r);
  assert.ok(iSensorRestore > 0 && iSensorRestore < r && iAddRestore > r, 'restore: diterapkan SETELAH rangka+kaca Sensor dibangun, SEBELUM masuk scene');
  // (c) panel Property memakai rumus yang sama (satu sumber kebenaran)
  const iT = jsx.indexOf('const applyTransparency = (block, pct) => {');
  assert.ok(iT > 0, 'applyTransparency ditemukan');
  const iUmum = jsx.indexOf('applyBlockTransparency(block, p);', iT);
  assert.ok(iUmum > iT, 'applyTransparency (jalur block biasa) memanggil applyBlockTransparency');
  assert.equal(jsx.includes('m.depthWrite = opacity > 0.5'), false, 'rumus opacity tidak ditulis dua kali');
  assert.ok(jsx.includes('setSensorTransparency(block, p)'), 'cabang Sensor tetap lewat setSensorTransparency');
  pass('perekat: 5 jalur penggandaan (termasuk Symmetry) + snapshot/restore + Property memakai satu helper');
}

console.log(`${n} PASS, 0 FAIL`);
