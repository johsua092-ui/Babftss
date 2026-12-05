// Regresi BAB 311: transparansi panel kaca Sensor.
// Pemilik (2026-12-05): "untuk sisi-sisi dindingnya ... masih kurang transparan".
//
// TERUKUR di app nyata SEBELUM patch: alpha panel 0,40 (jauh) – 0,50 (dekat).
// Karena `updateSensorViewCues` MENIMPA alpha tiap frame, GLASS_ALPHA saja
// tidak berpengaruh di simulator — nilai runtime-lah yang dijaga di sini.
// Menembus satu muka = 2 lapis → opasitas 1 − (1 − a)².
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachSensorParts, getSensorGlass, updateSensorViewCues } from './src/utils/nsiSensor.js';

const BATAS_ALPHA = { min: 0.20, max: 0.32 };   // rentang yang dijanjikan (0,24–0,30 + toleransi)

function makeSensor() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  m.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
  attachSensorParts(THREE, m, false);
  m.updateMatrixWorld(true);
  return m;
}

function alphaPanel(sensor) {
  const g = getSensorGlass(sensor);
  const col = g.geometry.getAttribute('color');
  const kind = g.geometry.getAttribute('partKind');
  const a = [];
  for (let i = 0; i < col.count; i++) if (kind.getX(i) === 1) a.push(+col.getW(i).toFixed(4));
  assert.ok(a.length > 0, 'geometri kaca harus punya vertex panel');
  return a;
}

// ── 1. ALPHA RUNTIME (setelah view-cue) untuk beberapa posisi kamera ────────
{
  const sensor = makeSensor();
  const glass = getSensorGlass(sensor);
  const posisiKamera = [
    [6, 5, 7], [-7, 3, 2], [0, 9, 0.01], [4, 1, -6], [0, 0.5, 8],
  ];
  let min = Infinity, max = -Infinity;
  for (const c of posisiKamera) {
    assert.equal(updateSensorViewCues(THREE, sensor, new THREE.Vector3(c[0], c[1], c[2])), true);
    for (const a of alphaPanel(sensor)) { min = Math.min(min, a); max = Math.max(max, a); }
  }
  assert.ok(min >= BATAS_ALPHA.min, `alpha panel minimal ${min} (< ${BATAS_ALPHA.min} = terlalu pudar)`);
  assert.ok(max <= BATAS_ALPHA.max, `alpha panel maksimal ${max} (> ${BATAS_ALPHA.max} = masih terlalu buram)`);
  console.log(`PASS alpha runtime panel ${min}–${max} pada ${posisiKamera.length} posisi kamera`);
}

// ── 2. MATERIAL: alphaTest harus jauh di bawah alpha, panel tidak boleh terbuang ──
{
  const sensor = makeSensor();
  const glass = getSensorGlass(sensor);
  updateSensorViewCues(THREE, sensor, new THREE.Vector3(6, 5, 7));
  const a = alphaPanel(sensor);
  const t = glass.material.alphaTest;
  assert.ok(t <= Math.min(...a) - 0.08,
    `alphaTest ${t} harus ≤ alpha min − 0,08 (${+(Math.min(...a) - 0.08).toFixed(3)}) supaya panel tidak terbuang`);
  assert.equal(glass.material.transparent, true, 'material kaca harus transparan');
  console.log(`PASS alphaTest ${t} vs alpha panel ${Math.min(...a)}–${Math.max(...a)} (margin ${(Math.min(...a) - t).toFixed(3)})`);
}

// ── 3. ALPHA AWAL (ikon/pratinjau, sebelum view-cue) juga tidak boleh buram ──
{
  const sensor = makeSensor();
  const a = alphaPanel(sensor);
  assert.ok(Math.max(...a) <= 0.45, `alpha awal panel maksimal ${Math.max(...a)} (harus ≤ 0,45)`);
  console.log(`PASS alpha awal panel ${Math.min(...a)}–${Math.max(...a)}`);
}

// ── 4. STATUS ON/OFF tidak mengubah alpha (hanya warna) ─────────────────────
{
  const sensor = makeSensor();
  const cam = new THREE.Vector3(6, 5, 7);
  updateSensorViewCues(THREE, sensor, cam);
  const off = alphaPanel(sensor);
  sensor.userData.sensor.on = true;
  updateSensorViewCues(THREE, sensor, cam);
  const on = alphaPanel(sensor);
  assert.deepEqual(on, off, 'alpha panel harus identik saat OFF dan ON');
  console.log('PASS alpha identik untuk status OFF dan ON');
}

// ── 5. Sensor LAMA (material alphaTest 0,25) wajib disinkronkan saat view-cue ──
// Tanpa ini: panel sisi jauh (alpha 0,24 < 0,25) TERBUANG pada Sensor yang
// sudah ada di scene ketika kode baru dimuat tanpa membangun ulang material.
{
  const sensor = makeSensor();
  const glass = getSensorGlass(sensor);
  glass.material.alphaTest = 0.25;                       // simulasi material lama
  updateSensorViewCues(THREE, sensor, new THREE.Vector3(6, 5, 7));
  assert.ok(glass.material.alphaTest <= Math.min(...alphaPanel(sensor)) - 0.08,
    `Sensor lama: alphaTest ${glass.material.alphaTest} masih di atas alpha panel → panel terbuang`);
  console.log(`PASS Sensor lama disinkronkan: alphaTest menjadi ${glass.material.alphaTest}`);
}

console.log('5 PASS, 0 FAIL');
