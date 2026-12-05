// Regresi BAB 307: penempatan di Sensor harus FLUSH ke MUKA LUAR kubus (0,5),
// bukan ke panel kaca (0,483). Plus aturan: block ANCHOR tidak boleh menyalakan.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachSensorParts, getSensorGlass } from './src/utils/nsiSensor.js';
import {
  calculateSensorFacePlacement, sensorLatchEligible,
} from './src/utils/sensorBehavior.js';

const HALF_NEW = 0.5;      // setengah tinggi block baru (1 blok)
const OUTER = 0.5;         // setengah sisi kubus Sensor

function makeSensor(scale = [1, 1, 1]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  m.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
  attachSensorParts(THREE, m, false);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.updateMatrixWorld(true);
  return m;
}

function topHit(sensor, x = 0, z = 0) {
  const glass = getSensorGlass(sensor);
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0));
  const hits = ray.intersectObject(sensor, true);
  const h = hits.find(v => v.object === glass && v.face.normal.y > 0.6);
  assert.ok(h, 'ray atas harus mengenai panel kaca Sensor');
  return h;
}

function sideHit(sensor) {
  const glass = getSensorGlass(sensor);
  const ray = new THREE.Raycaster(new THREE.Vector3(-3, 0.1, 0), new THREE.Vector3(1, 0, 0));
  const hits = ray.intersectObject(sensor, true);
  const h = hits.find(v => v.object === glass && Math.abs(v.face.normal.y) < 0.6);
  assert.ok(h, 'ray samping harus mengenai panel kaca Sensor');
  return h;
}

function placeOnFace(sensor, hit, normalOverride) {
  // normalOverride (bab 310): simulasikan pemanggil yang mengirim normal yang
  // SUDAH DIMUTASI (bukan vektor satuan) — persis kondisi bug di app nyata.
  const n = normalOverride
    ? new THREE.Vector3(normalOverride.x, normalOverride.y, normalOverride.z)
    : hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  const pos = sensor.getWorldPosition(new THREE.Vector3());
  const scl = sensor.getWorldScale(new THREE.Vector3());
  const placed = calculateSensorFacePlacement(hit.point, n, HALF_NEW, pos, scl, 0.5);
  return { placed, n };
}

// ── 1. MUKA ATAS: dasar block baru WAJIB tepat di muka luar (y = 0,5 × skala)
{
  const sensor = makeSensor();
  const hit = topHit(sensor);
  const { placed } = placeOnFace(sensor, hit);
  const bottom = placed.y - HALF_NEW;
  assert.ok(Math.abs(bottom - OUTER) < 1e-9,
    `dasar block di atas Sensor harus flush muka LUAR y=${OUTER}, dapat ${bottom} (selisih ${bottom - OUTER})`);
  console.log(`PASS atap: dasar block = ${bottom} (muka luar ${OUTER}), selisih ${+(bottom - OUTER).toFixed(9)}`);
}

// ── 2. MUKA SAMPING: sisi dalam block WAJIB tepat di muka luar (x = -0,5)
{
  const sensor = makeSensor();
  const hit = sideHit(sensor);
  const { placed } = placeOnFace(sensor, hit);
  const inner = placed.x + HALF_NEW;      // sisi block yang menempel ke sensor
  assert.ok(Math.abs(inner - (-OUTER)) < 1e-9,
    `sisi block harus flush muka LUAR x=${-OUTER}, dapat ${inner} (selisih ${inner + OUTER})`);
  console.log(`PASS samping: sisi block = ${inner} (muka luar ${-OUTER}), selisih ${+(inner + OUTER).toFixed(9)}`);
}

// ── 3. SENSOR BERSKALA: muka luar ikut skala
{
  const sensor = makeSensor([2, 1, 1]);
  const hit = topHit(sensor);
  const { placed } = placeOnFace(sensor, hit);
  const bottom = placed.y - HALF_NEW;
  assert.ok(Math.abs(bottom - OUTER) < 1e-9,
    `sensor skala (2,1,1): dasar block harus y=${OUTER}, dapat ${bottom}`);
  const sensor2 = makeSensor([2, 1, 1]);
  const sh = sideHit(sensor2);
  const { placed: p2 } = placeOnFace(sensor2, sh);
  const leftInner = p2.x + HALF_NEW;
  assert.ok(Math.abs(leftInner - (-2 * OUTER)) < 1e-9,
    `sensor skala X=2: sisi kiri luar = ${-2 * OUTER}, dapat ${leftInner}`);
  console.log(`PASS skala: atas bottom=${bottom}, kiri inner=${leftInner}`);
}

// ── 4. ATURAN ANCHOR: hanya block UNANCHOR yang boleh menyalakan Sensor
assert.equal(sensorLatchEligible({ userData: { isBlock: true, anchored: true } }), false,
  'block ANCHOR tidak boleh menyalakan Sensor');
assert.equal(sensorLatchEligible({ userData: { isBlock: true, anchored: false } }), true,
  'block UNANCHOR tetap boleh menyalakan Sensor');
assert.equal(sensorLatchEligible({ userData: { isBlock: true } }), false,
  'block tanpa status anchor (default anchor) tidak boleh menyalakan');
assert.equal(sensorLatchEligible(null), false, 'null aman');
console.log('PASS anchor: anchored/undefined = tidak menyalakan, unanchored = boleh');

// ── 5. bab 310: normal YANG BUKAN VEKTOR satuan wajib tetap menghasilkan flush.
//    AKAR NYATA "tenggelam 1 stud" di app: pemanggil memutasi n dengan
//    multiplyScalar(_halfNew) → n = (0, 0,5, 0) → offset dari pusat Sensor
//    hanya 0,5 (harus 1,0) → pusat block tepat di muka atas Sensor.
{
  const sensor = makeSensor();
  const hit = topHit(sensor);
  const { placed } = placeOnFace(sensor, hit, { x: 0, y: 0.5, z: 0 });
  const bottom = placed.y - HALF_NEW;
  assert.ok(Math.abs(bottom - OUTER) < 1e-9,
    `normal (0,0,5,0): dasar block harus ${OUTER}, dapat ${bottom} (tenggelam ${(OUTER - bottom).toFixed(3)} unit)`);
  const s2 = makeSensor();
  const h2 = sideHit(s2);
  const { placed: p2 } = placeOnFace(s2, h2, { x: -0.5, y: 0, z: 0 });
  const inner = p2.x + HALF_NEW;
  assert.ok(Math.abs(inner - (-OUTER)) < 1e-9,
    `normal (-0,5,0,0): sisi block harus ${-OUTER}, dapat ${inner}`);
  console.log(`PASS normal bukan satuan: atas bottom=${bottom} samping inner=${inner}`);
}

// ── 6. bab 310: Sensor dirotasi 90° (muka atas menghadap dunia-KIRI) juga flush
{
  const sensor = makeSensor();
  sensor.rotation.z = Math.PI / 2;
  sensor.updateMatrixWorld(true);
  const glass = getSensorGlass(sensor);
  const ray = new THREE.Raycaster(new THREE.Vector3(-3, 0, 0), new THREE.Vector3(1, 0, 0));
  const h = ray.intersectObject(sensor, true).find(v => v.object === glass && v.face.normal.y > 0.6);
  assert.ok(h, 'Sensor dirotasi harus tetap kena ray dari kiri');
  const n = h.face.normal.clone().transformDirection(glass.matrixWorld);   // satu kali, vektor satuan
  const placed = calculateSensorFacePlacement(
    h.point, n, HALF_NEW, sensor.getWorldPosition(new THREE.Vector3()),
    sensor.getWorldScale(new THREE.Vector3()), 0.5,
  );
  const inner = placed.x + HALF_NEW;          // sisi block yang menempel ke Sensor
  assert.ok(Math.abs(inner - (-OUTER)) < 1e-9,
    `Sensor rotasi 90°: sisi block harus ${-OUTER}, dapat ${inner}`);
  console.log(`PASS Sensor rotasi 90°: sisi block = ${inner} (muka luar ${-OUTER})`);
}

console.log('6 PASS, 0 FAIL');
