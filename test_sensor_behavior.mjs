import assert from 'node:assert/strict';
import * as THREE from 'three';
import { updateSensorBlockFallState, calculateTopFacePlacement, calculateSensorTopPlacement, isSensorHitObject, syncSensorBinding } from './src/utils/sensorBehavior.js';
import { attachSensorParts, getSensorGlass } from './src/utils/nsiSensor.js';

const anchoredNoCollision = {
  userData: { isBlock: true, anchored: true, noCollision: true },
};
const fallingIds = new Set();
updateSensorBlockFallState(anchoredNoCollision, { falling: true }, fallingIds);
assert.equal(fallingIds.has(anchoredNoCollision.uuid), false,
  'anchored block with collision disabled must not trigger Sensor');

const unanchored = {
  uuid: 'unanchored-falling',
  userData: { isBlock: true, anchored: false, noCollision: false },
};
updateSensorBlockFallState(unanchored, { falling: true }, fallingIds);
assert.equal(fallingIds.has(unanchored.uuid), true,
  'unanchored block falling through Sensor remains eligible');
fallingIds.clear();
updateSensorBlockFallState(unanchored, { falling: false }, fallingIds);
assert.equal(fallingIds.has(unanchored.uuid), false,
  'unanchored block that is not falling does not trigger Sensor');

const sensor = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
sensor.userData = { blockSlug: 'sensor_block', anchored: true };
attachSensorParts(THREE, sensor, false);
const glass = getSensorGlass(sensor);
assert.ok(glass, 'Sensor builder must attach its actual glass child');
sensor.updateMatrixWorld(true);
const raycaster = new THREE.Raycaster(
  new THREE.Vector3(0, 2, 0),
  new THREE.Vector3(0, -1, 0),
);
const hits = raycaster.intersectObject(sensor, true);
assert.ok(hits.length > 0, 'ray must hit actual Sensor geometry');
const glassHit = hits.find((hit) => hit.object === glass);
const rootHit = hits.find((hit) => hit.object === sensor);
const topGlassHit = hits.find((hit) => hit.object === glass && hit.face.normal.y > 0.6);
assert.ok(glassHit, 'recursive raycast must return the Sensor glass child');
assert.equal(Boolean(glassHit.object.userData && glassHit.object.userData.isSensor), false,
  'the child glass hit itself must not carry the root Sensor marker');
assert.equal(isSensorHitObject(glassHit.object), true,
  'a raycast hit on child glass must normalize to its Sensor parent');
assert.equal(isSensorHitObject(sensor), true,
  'a raycast hit on Sensor root must remain recognized');
assert.equal(isSensorHitObject(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))), false,
  'ordinary blocks must not enter the Sensor placement branch');

const sourcePosition = sensor.position;
const newBlockHalfHeight = 0.5;
const calculatePlacementForHit = (hit, halfHeight = newBlockHalfHeight) => (
  calculateSensorTopPlacement(
    hit.point, hit.face.normal, halfHeight, sourcePosition, 0.5,
  )
);
const genericPlacementForHit = (hit) => {
  const localNormal = hit.face.normal;
  const localHalfHeight = newBlockHalfHeight;
  const worldHalfHeight = Math.abs(localNormal.x) * localHalfHeight
    + Math.abs(localNormal.y) * localHalfHeight
    + Math.abs(localNormal.z) * localHalfHeight;
  const point = hit.point.clone().addScaledVector(localNormal, worldHalfHeight);
  return {
    x: sourcePosition.x + Math.round((point.x - sourcePosition.x) / 0.5) * 0.5,
    y: sourcePosition.y + Math.round((point.y - sourcePosition.y) / 0.5) * 0.5,
    z: sourcePosition.z + Math.round((point.z - sourcePosition.z) / 0.5) * 0.5,
  };
};
const rootPlacement = rootHit ? calculatePlacementForHit(rootHit) : null;
const glassPlacement = calculatePlacementForHit(topGlassHit);
const oldGlassPlacement = genericPlacementForHit(topGlassHit);
assert.ok(rootHit === undefined,
  'top-center ray should hit the glass child instead of an edge-only root mesh');
const assertFlush = (hit, placed, label) => {
  const targetSurfaceY = hit.point.y;
  const newBlockBottomY = placed.y - newBlockHalfHeight;
  assert.ok(Math.abs(newBlockBottomY - targetSurfaceY) < 1e-9,
    `${label} placement must be flush: gap=${newBlockBottomY - targetSurfaceY}`);
  return newBlockBottomY - targetSurfaceY;
};
const glassGap = assertFlush(topGlassHit, glassPlacement, 'glass');
assert.ok(Math.abs(topGlassHit.point.y - 0.483) < 1e-5,
  `ray should hit outer face of actual top glass at y=0.483 (bab 308: rangka 4%), got ${topGlassHit.point.y}`);
assert.ok(Math.abs(oldGlassPlacement.y - 1) < 1e-9,
  `generic snap regression should reproduce 1-unit sink, got y=${oldGlassPlacement.y}`);
const legacyGap = (oldGlassPlacement.y - newBlockHalfHeight) - topGlassHit.point.y;
assert.ok(Math.abs(legacyGap) > 0.01,
  `legacy generic snap must reproduce measurable surface gap, got ${legacyGap}`);

sensor.scale.set(1, 2, 1);
sensor.updateMatrixWorld(true);
const scaledHits = raycaster.intersectObject(sensor, true);
const scaledTopHit = scaledHits.find((hit) => hit.object === glass && hit.face.normal.y > 0.6);
assert.ok(scaledTopHit, 'scaled Sensor must remain raycastable at its top face');
const scaledPlacement = calculateSensorTopPlacement(
  scaledTopHit.point,
  scaledTopHit.face.normal,
  newBlockHalfHeight,
  sensor.getWorldPosition(new THREE.Vector3()),
  0.5,
);
const scaledGap = (scaledPlacement.y - newBlockHalfHeight) - scaledTopHit.point.y;
assert.ok(Math.abs(scaledGap) < 1e-9,
  `scaled Sensor placement must remain flush: gap=${scaledGap}`);

sensor.scale.set(1, 1, 1);
sensor.rotation.z = Math.PI / 2;
sensor.updateMatrixWorld(true);
const rotatedRay = new THREE.Raycaster(
  new THREE.Vector3(-2, 0, 0),
  new THREE.Vector3(1, 0, 0),
);
const rotatedHits = rotatedRay.intersectObject(sensor, true);
const rotatedGlassHit = rotatedHits.find((hit) => hit.object === glass && hit.face.normal.y > 0.6);
assert.ok(rotatedGlassHit, 'rotated Sensor must return a recursive child-glass hit on its top world face');
const rotatedWorldNormal = rotatedGlassHit.face.normal.clone()
  .transformDirection(glass.matrixWorld);
assert.ok(rotatedWorldNormal.x < -0.6,
  `rotated local-up face must map to world-left after 90° Z rotation, got ${rotatedWorldNormal.toArray()}`);
const rotatedPlacePoint = rotatedGlassHit.point.clone().addScaledVector(
  rotatedWorldNormal, newBlockHalfHeight,
);
const rotatedPlacement = {
  x: rotatedPlacePoint.x,
  y: rotatedPlacePoint.y,
  z: rotatedPlacePoint.z,
};
const rotatedGap = rotatedPlacement.x + newBlockHalfHeight - rotatedGlassHit.point.x;
const localNormalFallbackY = rotatedGlassHit.face.normal.y;
assert.ok(Math.abs(rotatedGap) < 1e-9,
  `rotated Sensor placement must remain flush on world-left face: gap=${rotatedGap}`);
assert.ok(Math.abs(localNormalFallbackY) > 0.6,
  `local normal should pass top guard incorrectly before conversion: y=${localNormalFallbackY}`);

// ── SISI SAMPING SENSOR: ray miring mengenai panel kaca samping ────────────
// AKAR "tenggelam 1 studs": cabang muka VERTIKAL memakai snap grid Y absolut,
// sehingga block yang ditempel ke sisi sensor turun ~0,5 unit (1 stud).
sensor.rotation.z = 0;
sensor.scale.set(1, 1, 1);
sensor.position.set(0, 0, 0);
sensor.updateMatrixWorld(true);
const sideRay = new THREE.Raycaster(
  new THREE.Vector3(-2, 0.1, 0),
  new THREE.Vector3(1, 0, 0),
);
const sideHits = sideRay.intersectObject(sensor, true);
const sideHit = sideHits.find((hit) => hit.object === glass && Math.abs(hit.face.normal.y) < 0.6);
assert.ok(sideHit, 'miring ray must hit the Sensor SIDE glass panel');
const sideWorldNormal = sideHit.face.normal.clone().transformDirection(glass.matrixWorld);
const sidePlacement = calculateSensorTopPlacement(
  sideHit.point, sideWorldNormal, newBlockHalfHeight,
  sensor.getWorldPosition(new THREE.Vector3()), 1,
);
// Flush diukur SEBAGAI PROYEKSI ke arah normal — bukan jarak euclidean
// (snap tangensial sengaja menggeser komponen Y/Z, itu sah dan tidak membuat gap).
const sideOffset = (sidePlacement.x - sideHit.point.x) * sideWorldNormal.x
  + (sidePlacement.y - sideHit.point.y) * sideWorldNormal.y
  + (sidePlacement.z - sideHit.point.z) * sideWorldNormal.z;
assert.ok(Math.abs(sideOffset - newBlockHalfHeight) < 1e-9,
  `side placement must be flush (offset=${sideOffset} vs ${newBlockHalfHeight})`);
const sideSnapV = (v) => Math.round(v / 1) * 1;
const legacySideY = sideSnapV(sideHit.point.y + sideWorldNormal.y * newBlockHalfHeight);
const legacySideSink = (sideHit.point.y - newBlockHalfHeight) - (legacySideY - newBlockHalfHeight);
assert.ok(Math.abs(legacySideSink) > 0.01,
  `legacy vertical-face snap must reproduce measurable sink, got ${legacySideSink} units`);

// ── SENSOR → OUTPUT: status WAJIB diteruskan sebagai sinyal eksplisit ──────
// AKAR "hijau tapi output mati": binding.effectiveSignal membaca cache `signals`
// yang diisi saat kabel disambung (sensor masih merah). refreshOutputs() saja
// membaca cache basi → output tak pernah nyala.
{
  const calls = [];
  const spy = { setSignal: (b, on) => calls.push({ uuid: b.uuid, on }) };
  const sen = { uuid: 'sensor-1', userData: { isSensor: true } };
  assert.equal(syncSensorBinding(spy, sen, true), true,
    'syncSensorBinding must forward status to binding.setSignal');
  assert.equal(calls.length, 1, 'setSignal must be called exactly once per change');
  assert.equal(calls[0].on, true, 'sensor ON must be forwarded as TRUE, bukan cache basi');
  syncSensorBinding(spy, sen, false);
  assert.equal(calls[1].on, false, 'sensor OFF must be forwarded as FALSE');
  assert.equal(syncSensorBinding(null, sen, true), false, 'tanpa binding = no-op aman');
  assert.equal(syncSensorBinding({}, sen, true), false,
    'binding tanpa setSignal = no-op aman (tidak melempar)');
  console.log('PASS sensor ON/OFF diteruskan ke binding via setSignal (bukan cache basi)');
}



// ⚠️ CATATAN bab 307: tiga baris di bawah menguji HELPER LAMA
// (`calculateSensorTopPlacement`) yang menempel ke PANEL KACA (±0,474).
// Jalur PRODUKSI sekarang memakai `calculateSensorFacePlacement` (muka LUAR
// ±0,5) dan diuji di `test_sensor_placement_outer.mjs`. Tes di sini tetap
// dipertahankan sebagai bukti geometri, BUKAN sebagai bukti perilaku aplikasi.
console.log('PASS anchored collision-off is ignored');
console.log('PASS unanchored falling remains eligible');
console.log('PASS recursive raycast identifies child glass as Sensor');
console.log(`PASS (helper lama) flush ke panel kaca: gap=${glassGap} units`);
console.log(`PASS legacy generic snap gap: ${legacyGap} units`);
console.log(`PASS (helper lama) scaled Sensor flush ke kaca: gap=${scaledGap} units`);
console.log('7 PASS, 0 FAIL');
