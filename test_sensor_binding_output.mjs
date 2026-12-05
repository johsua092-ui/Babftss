// Regresi BAB 305c: Sensor HIJAU (ON) WAJIB menyalakan OUTPUT yang ter-binding.
// Akar bug terukur: `binding.effectiveSignal` memprioritaskan cache `signals`
// yang diisi `adoptSignal` saat kabel disambung (sensor masih MERAH = false).
// `refreshOutputs()` hanya membaca cache itu → bohlam tetap mati selamanya.
// Fix: jalur Sensor memanggil `binding.setSignal` (via `syncSensorBinding`).
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBindingSystem } from './src/utils/nsiBinding.js';
import { syncSensorBinding } from './src/utils/sensorBehavior.js';
import { attachSensorParts } from './src/utils/nsiSensor.js';

// Stub canvas minimal: aura output dibuat lewat CanvasTexture 2D.
globalThis.document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({
      createRadialGradient: () => ({ addColorStop: () => {} }),
      fillRect: () => {},
      set fillStyle(_v) {},
      get fillStyle() { return null; },
    }),
  }),
};

const scene = new THREE.Scene();
const toastLog = [];
const toast = {
  success: (m) => toastLog.push(['success', m]),
  warning: (m) => toastLog.push(['warning', m]),
  error: (m) => toastLog.push(['error', m]),
  info: (m) => toastLog.push(['info', m]),
};

const sensor = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshStandardMaterial(),
);
sensor.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
sensor.position.set(0, 0, 0);
attachSensorParts(THREE, sensor, false);

const bulb = new THREE.Mesh(
  new THREE.BoxGeometry(0.3, 0.45, 0.3),
  new THREE.MeshStandardMaterial(),
);
bulb.userData = { blockSlug: 'light_bulb', anchored: true };
bulb.position.set(2, 0, 0);

scene.add(sensor, bulb);

const binding = createBindingSystem(THREE, {
  scene,
  getBlocks: () => [sensor, bulb],
  toast,
});
binding.enable();

const first = binding.click(sensor);
const second = binding.click(bulb);
assert.equal(binding.wireCount, 1,
  `klik INPUT lalu OUTPUT harus membuat 1 kabel (dapat ${binding.wireCount}, klik=${first.ok}/${second.ok})`);

const glow = bulb.userData.__bindGlow;
assert.ok(glow, 'output harus punya glow shell setelah kabel dibuat');
assert.equal(glow.visible, false, 'sensor MERAH → output mati');

// ── Reproduksi bug: kabel disambung saat sensor merah mengisi cache false.
//    `refreshOutputs()` saja TIDAK pernah bisa menyalakan output. ──
binding.refreshOutputs();
assert.equal(bulb.userData.__bindGlow.visible, false,
  'refreshOutputs() membaca cache basi → ini reproduksi bug lama');

// ── Fix: status Sensor diteruskan eksplisit sebagai sinyal. ──
assert.equal(syncSensorBinding(binding, sensor, true), true,
  'syncSensorBinding harus tersedia dan dijalankan');
assert.equal(binding.signalOf(sensor), true, 'cache sinyal harus jadi TRUE');
assert.equal(glow.visible, true,
  'Sensor HIJAU wajib menyalakan OUTPUT (regresi bab 305c)');
assert.ok(bulb.userData.__bindLight, 'PointLight output terpasang');
assert.ok(bulb.userData.__bindLight.intensity > 0,
  `PointLight wajib menyala, dapat ${bulb.userData.__bindLight.intensity}`);

binding.refreshOutputs();
assert.equal(glow.visible, true, 'refreshOutputs tidak boleh mematikan output yang sudah ON');

syncSensorBinding(binding, sensor, false);
assert.equal(binding.signalOf(sensor), false, 'cache sinyal harus kembali FALSE');
assert.equal(glow.visible, false, 'Sensor MERAH kembali → OUTPUT mati');
assert.ok(!(bulb.userData.__bindLight && bulb.userData.__bindLight.intensity > 0),
  'PointLight ikut mati saat sensor merah');

console.log('PASS sensor ON menyalakan output (glow + PointLight) via setSignal');
console.log('PASS refreshOutputs() membuktikan cache basi = bug lama');
console.log('PASS sensor OFF mematikan output kembali');
console.log(`wires=${binding.wireCount} glow=${glow.visible} light=${bulb.userData.__bindLight ? bulb.userData.__bindLight.intensity : null}`);
console.log('3 PASS, 0 FAIL');
