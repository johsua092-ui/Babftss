// Regresi BAB 309: tebal rangka Sensor WAJIB tetap tipis di DUNIA walau di-scale.
// Keluhan pemilik: "ketika saya scale, tiba tiba jadi tebel brutal gak karuan!
// harusnya ya tetap tipis kayak awal".
//
// AKAR: tebal rangka di-BAKE ke geometri lokal (0,04). mesh.scale mengalikan
// semuanya, jadi tebal dunia = 0,04 × skala (dan TIDAK seragam pada scale
// per-sumbu: 8 dari 12 rusuk menebal hanya pada satu arah).
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  attachSensorParts, getSensorGlass, makeSensorFrameGeometry,
  applySensorScaleCompensation,
} from './src/utils/nsiSensor.js';

const W = 0.04;             // tebal rangka dunia yang dijanjikan
const VERTS_PER_BOX = 36;   // _box(flat) = 6 kuad × 6 vertex = 36 vertex berurutan
let GROUPS = 0;             // kelompok uji yang lulus (dihitung, bukan ditulis tangan)
let MEAS = 0;               // jumlah pengukuran tebal yang dijalankan
function ok(msg) { GROUPS++; console.log(msg); }

/** Ukuran DUNIA kotak rusuk ke-i (blok 36 vertex berurutan di buffer). */
function boxSize(block, i) {
  const pos = block.geometry.getAttribute('position');
  const s = block.scale;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let k = VERTS_PER_BOX * i; k < VERTS_PER_BOX * (i + 1); k++) {
    const v = [pos.getX(k) * s.x, pos.getY(k) * s.y, pos.getZ(k) * s.z];
    for (let a = 0; a < 3; a++) {
      mn[a] = Math.min(mn[a], v[a]);
      mx[a] = Math.max(mx[a], v[a]);
    }
  }
  return mx.map((v, a) => +(v - mn[a]).toFixed(6));
}

/** Tabel tebal DUNIA: 12 rusuk × 2 sumbu tebal (sumbu panjang rusuk dilewati). */
function thicknessTable(block) {
  assert.equal(block.geometry.getAttribute('position').count, 12 * VERTS_PER_BOX,
    'rangka harus terdiri dari tepat 12 kotak rusuk (urutan: 4 X, 4 Y, 4 Z)');
  const out = {};
  for (let i = 0; i < 4; i++) {
    const bx = boxSize(block, i), by = boxSize(block, 4 + i), bz = boxSize(block, 8 + i);
    out[`rusuk-X#${i} tebal-Y`] = bx[1];
    out[`rusuk-X#${i} tebal-Z`] = bx[2];
    out[`rusuk-Y#${i} tebal-X`] = by[0];
    out[`rusuk-Y#${i} tebal-Z`] = by[2];
    out[`rusuk-Z#${i} tebal-X`] = bz[0];
    out[`rusuk-Z#${i} tebal-Y`] = bz[1];
  }
  MEAS += 24;
  return out;
}

const worst = (t) => Math.max(...Object.values(t));
const best = (t) => Math.min(...Object.values(t));

function makeSensor(scale) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  m.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  attachSensorParts(THREE, m, false);
  m.updateMatrixWorld(true);
  return m;
}

// ── 0. REPRODUKSI BUG (geometri lama tanpa kompensasi) ─────────────────────
{
  const plain = new THREE.Mesh(makeSensorFrameGeometry(THREE));
  plain.scale.set(1, 1, 1);
  assert.ok(Math.abs(worst(thicknessTable(plain)) - W) < 1e-6, 'skala 1: tebal = 0,04');
  plain.scale.set(2, 2, 2);
  const t2 = thicknessTable(plain);
  assert.ok(best(t2) > 0.07, `bug lama: scale 2× menebalkan SEMUA rusuk (terukur ${best(t2)})`);
  plain.scale.set(1, 3, 1);
  const t3 = thicknessTable(plain);
  assert.ok(worst(t3) > 0.11 && best(t3) < 0.05,
    `bug lama: scale Y=3 menebalkan tidak seragam (max ${worst(t3)}, min ${best(t3)})`);
  plain.scale.set(1, 1, 5);
  const t5 = thicknessTable(plain);
  assert.ok(worst(t5) > 0.19, `bug lama: scale Z=5 → tebal ${worst(t5)}`);
  console.log(`REPRO bug lama: 2× → ${best(t2)}–${worst(t2)} ; (1,3,1) → ${best(t3)}–${worst(t3)} ; (1,1,5) → ${best(t5)}–${worst(t5)} (harusnya ${W})`);
}

// ── 1. SCALE SERAGAM ───────────────────────────────────────────────────────
for (const sc of [[2, 2, 2], [3, 3, 3], [0.5, 0.5, 0.5]]) {
  const t = thicknessTable(makeSensor(sc));
  for (const [k, v] of Object.entries(t)) {
    assert.ok(Math.abs(v - W) < 1e-5, `scale ${sc}: ${k} = ${v}, harus ${W}`);
  }
  ok(`scale ${sc}: 24 ukuran tebal semuanya ${W}`);
}

// ── 2. SCALE PER-SUMBU — kasus paling parah pada kode lama ─────────────────
for (const sc of [[1, 3, 1], [1, 1, 5], [1, 4, 2]]) {
  const t = thicknessTable(makeSensor(sc));
  for (const [k, v] of Object.entries(t)) {
    assert.ok(Math.abs(v - W) < 1e-5, `scale ${sc}: ${k} = ${v}, harus ${W}`);
  }
  ok(`scale ${sc}: 24 ukuran tebal semuanya ${W}`);
}

// ── 3. SCALE SETELAH BLOCK JADI (jalur gizmo/panel/marquee) ────────────────
{
  const m = makeSensor([1, 1, 1]);
  const glass = getSensorGlass(m);
  assert.equal(applySensorScaleCompensation(THREE, m), false,
    'skala belum berubah → tidak boleh membangun ulang');
  m.scale.set(1, 4, 2);
  assert.equal(applySensorScaleCompensation(THREE, m), true, 'skala berubah → bangun ulang');
  const t = thicknessTable(m);
  for (const [k, v] of Object.entries(t)) {
    assert.ok(Math.abs(v - W) < 1e-5, `scale (1,4,2) setelah jadi: ${k} = ${v}, harus ${W}`);
  }
  assert.equal(getSensorGlass(m), glass, 'mesh kaca tetap objek sama (hanya geometri diganti)');
  assert.ok(glass.geometry && glass.geometry.getAttribute('position'), 'geometri kaca baru valid');
  assert.equal(applySensorScaleCompensation(THREE, m), false, 'panggilan ulang tanpa perubahan = no-op');
  ok('scale (1,4,2) setelah block jadi: 24 ukuran tebal semuanya', W);
}

// ── 4. BBOX TIDAK BOLEH BERUBAH (dipakai deteksi volume & placement) ───────
for (const sc of [[2, 2, 2], [1, 3, 1], [0.5, 0.5, 0.5]]) {
  const m = makeSensor(sc);
  m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox;
  for (const k of ['x', 'y', 'z']) {
    assert.ok(Math.abs(b.max[k] - 0.5) < 1e-6 && Math.abs(b.min[k] + 0.5) < 1e-6,
      `bbox lokal harus tetap kubus ±0,5 pada skala ${sc} (sumbu ${k})`);
  }
}
ok('bbox lokal tetap ±0,5 pada 3 skala');

// ── 5. SKALA SANGAT KECIL: aman (clamp), tanpa NaN ─────────────────────────
{
  const m = makeSensor([0.05, 0.05, 0.05]);
  const pos = m.geometry.getAttribute('position');
  let nan = 0;
  for (let i = 0; i < pos.count * 3; i++) if (!Number.isFinite(pos.array[i])) nan++;
  assert.equal(nan, 0, 'skala 0,05 tidak boleh menghasilkan NaN');
  const t = thicknessTable(m);
  assert.ok(best(t) > 0 && worst(t) <= W + 1e-5,
    `skala kecil: tebal dunia ${best(t)}–${worst(t)} harus >0 dan ≤ ${W}`);
  ok(`skala 0,05: tebal dunia ${best(t)}–${worst(t)} (clamp), tanpa NaN`);
}

// ── 6. PARENT GROUP DI-SCALE (seleksi ganda lewat group gizmo) ─────────────
// Pengukuran memakai matrixWorld (jalur independen dari helper produksi).
{
  const grp = new THREE.Group();
  grp.scale.set(2, 2, 2);
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  m.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
  grp.add(m);
  attachSensorParts(THREE, m, false);          // attach SAAT parent sudah 2×
  const measure = () => {
    grp.updateMatrixWorld(true);
    const e = m.matrixWorld.elements;
    const col = (i) => Math.hypot(e[i], e[i + 1], e[i + 2]);
    return thicknessTable({ geometry: m.geometry, scale: { x: col(0), y: col(4), z: col(8) } });
  };
  let t = measure();
  for (const [k, v] of Object.entries(t)) assert.ok(Math.abs(v - W) < 1e-5, `group 2× saat attach: ${k} = ${v}`);
  grp.scale.set(3, 1, 2);                      // drag multi-select mengubah group
  assert.equal(applySensorScaleCompensation(THREE, m), true, 'skala group berubah → bangun ulang');
  t = measure();
  for (const [k, v] of Object.entries(t)) assert.ok(Math.abs(v - W) < 1e-5, `group (3,1,2): ${k} = ${v}`);
  ok('parent group 2× lalu (3,1,2): 24 ukuran tebal semuanya', W);
}

// ── 7. SKALA NEGATIF (mirror) TIDAK BOLEH MELEMPAR / NaN ────────────────────
{
  const m = makeSensor([-2, 1, 1]);
  const t = thicknessTable(m);
  for (const [k, v] of Object.entries(t)) assert.ok(Math.abs(v - W) < 1e-5, `skala (-2,1,1): ${k} = ${v}`);
  ok('skala (-2,1,1): 24 ukuran tebal semuanya', W);
}

console.log(`${GROUPS} kelompok PASS, ${MEAS} pengukuran tebal dijalankan, 0 FAIL`);
