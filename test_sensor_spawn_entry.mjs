import * as THREE from 'three';
import { updateSensorMotionCache } from './src/utils/sensorMotionCache.js';
import { spawnBoxOutside, sensorWorldBox } from './src/utils/nsiSensor.js';
import { sensorLatchEligible, sensorActivationState, updateSensorTriggerLatch, resetSensorTriggerState } from './src/utils/sensorBehavior.js';

let pass = 0;
let fail = 0;
function check(condition, message) {
  if (condition) {
    pass++;
    console.log(`PASS ${message}`);
  } else {
    fail++;
    console.error(`FAIL ${message}`);
  }
}

// ── 1. Cache harus menandai sampel PERTAMA ────────────────────────────────
// AKAR BUG bab 305: saat FPS rendah, frame sampel pertama sebuah block sudah
// berada di dalam volume sensor. Tanpa flag `first`, sistem menyimpulkan
// block "sudah di dalam sejak awal" (prevInside) dan latch tidak pernah bisa
// terjadi karena `falling` baru diketahui pada sampel kedua.
{
  const cache = new WeakMap();
  const block = {
    uuid: 'mesh-1',
    position: { x: 0, y: 1.5, z: 0 },
    userData: { isSensor: false, anchored: false },
  };
  const s1 = updateSensorMotionCache(cache, block);
  check(s1.first === true, 'sampel pertama ditandai first=true');
  check(s1.falling === false, 'sampel pertama tidak dianggap jatuh');
  block.position.y = 1.4;
  const s2 = updateSensorMotionCache(cache, block);
  check(s2.first === false, 'sampel kedua ditandai first=false');
  check(s2.falling === true, 'sampel kedua mendeteksi jatuh');
}

// ── 2. Posisi SPAWN menentukan "masuk dari luar" ──────────────────────────
{
  const sensorRoot = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  sensorRoot.scale.set(2, 1, 1);
  sensorRoot.updateMatrixWorld(true);
  const worldBox = sensorWorldBox(THREE, sensorRoot);
  check(Math.abs(worldBox.min.x + 0.88) < 1e-9
    && Math.abs(worldBox.max.x - 0.88) < 1e-9,
  'volume Sensor memakai skala dunia parent');

  const sensorBox = new THREE.Box3(
    new THREE.Vector3(-0.44, 0.06, -0.44),
    new THREE.Vector3(0.44, 0.94, 0.44),
  );
  const above = {
    position: new THREE.Vector3(0, 0.8, 0),
    userData: { isBlock: true, spawnPos: { x: 0, y: 1.5, z: 0 } },
    geometry: new THREE.BoxGeometry(1, 1, 1),
    scale: new THREE.Vector3(1, 1, 1),
  };
  above.geometry.computeBoundingBox();
  check(spawnBoxOutside(THREE, above, sensorBox) === true,
    'spawn di ATAS kulit sensor = masuk dari luar (boleh menyalakan)');

  const droppedPastVolume = {
    position: new THREE.Vector3(0, -0.5, 0),
    userData: { isBlock: true, spawnPos: { x: 0, y: 1.5, z: 0 } },
    geometry: new THREE.BoxGeometry(1, 1, 1),
    scale: new THREE.Vector3(1, 1, 1),
  };
  droppedPastVolume.geometry.computeBoundingBox();
  check(spawnBoxOutside(THREE, droppedPastVolume, sensorBox) === true,
    'spawn dari luar tetap terdeteksi setelah block jatuh melewati volume');

  const belly = {
    position: new THREE.Vector3(0, 0.5, 0),
    userData: { isBlock: true, spawnPos: { x: 0, y: 0.5, z: 0 } },
    geometry: new THREE.BoxGeometry(1, 1, 1),
    scale: new THREE.Vector3(1, 1, 1),
  };
  belly.geometry.computeBoundingBox();
  check(spawnBoxOutside(THREE, belly, sensorBox) === false,
    'spawn di PERUT sensor = bukan masuk dari luar (tidak menyalakan)');

  const legacy = {
    position: new THREE.Vector3(0, 0.5, 0),
    userData: { isBlock: true },
    geometry: new THREE.BoxGeometry(1, 1, 1),
    scale: new THREE.Vector3(1, 1, 1),
  };
  legacy.geometry.computeBoundingBox();
  check(spawnBoxOutside(THREE, legacy, sensorBox) === true,
    'block lama tanpa spawnPos = perilaku lama (fallback true)');
}


// ── ATURAN PEMILIK: anchored block tidak pernah eligible ───────────────────
{
  const cases = [
    [{ anchored: true }, false, 'anchored block tidak eligible'],
    [{ anchored: false }, true, 'unanchored block eligible untuk uji entry/fall'],
    [{ anchored: undefined }, false, 'anchor tidak diketahui dianggap anchored'],
  ];
  for (const [input, expected, label] of cases) {
    const actual = sensorLatchEligible({ userData: { isBlock: true, anchored: input.anchored } });
    check(actual === expected, `${label} (hasil=${actual})`);
  }
}


// ── BYPASS REGRESSION: sumber self-hit hanya boleh dihitung untuk unanchored ──
{
  const cases = [
    [{ anchored: true, falling: true, selfHit: true, overlapping: true }, false, 'anchored overlap tidak mewarisi self-hit Sensor'],
    [{ anchored: false, falling: true, selfHit: true, overlapping: true }, true, 'unanchored Sensor-penetration tetap boleh ON'],
    [{ anchored: true, falling: false, selfHit: false, overlapping: true }, false, 'anchored overlap tanpa trigger tetap OFF'],
  ];
  for (const [input, expected, label] of cases) {
    const actual = sensorActivationState(input);
    check(actual === expected, `${label} (hasil=${actual})`);
  }
}


// ── TRANSISI PEMILIK: unanchor saat sudah di dalam langsung boleh trigger ────
{
  const hits = new Set();
  updateSensorTriggerLatch(hits, 'inside-1', {
    anchored: false, entered: false, falling: true, selfHit: false, overlapping: true, wasInside: true,
  });
  check(hits.has('inside-1'),
    'block anchored di dalam lalu di-unanchor dan jatuh dapat trigger');
  updateSensorTriggerLatch(hits, 'inside-1', {
    anchored: true, entered: false, falling: false, selfHit: false, overlapping: true,
  });
  check(hits.has('inside-1'),
    'block yang sudah latch tetap ON setelah re-anchor selama masih di volume');
  updateSensorTriggerLatch(hits, 'inside-1', {
    anchored: true, entered: false, falling: false, selfHit: false, overlapping: false,
  });
  check(!hits.has('inside-1'), 'latch dilepas setelah block keluar dari volume');
}


// ── Scale Sensor = perubahan fisik → reset merah + hapus latch ───────────────
{
  const hits = new Set(['moving-1']);
  const state = { on: true };
  resetSensorTriggerState(hits, state);
  check(hits.size === 0 && state.on === false,
    'scale Sensor mengosongkan hits dan reset ON ke merah');
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
