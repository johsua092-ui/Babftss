// Ukur biaya evaluasi Gate: gatePorts + evalGate + settleGates.
import * as THREE from './node_modules/three/build/three.module.js';
const NB = await import('./src/utils/nsiBinding.js');
const GS = await import('./src/utils/nsiGate.js');
const scene = new THREE.Scene();
const blocks = [];
const sys = NB.createBindingSystem(THREE, { scene, getBlocks: () => blocks, toast: Object.assign(() => {}, { success: () => {}, info: () => {}, warning: () => {}, error: () => {} }) });
sys.enable();
function buatGate(x) {
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.375, 0.5), new THREE.MeshBasicMaterial());
  g.position.set(x, 0, 0);
  g.userData.isBlock = true; g.userData.blockSlug = 'gate'; g.userData.isGate = true;
  g.userData.gate = { op: 'XOR', not: false };
  scene.add(g); blocks.push(g);
  return g;
}
function buatSumber(x) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial());
  s.position.set(x, 0, 0);
  s.userData.isBlock = true; s.userData.blockSlug = 'switch';
  scene.add(s); blocks.push(s);
  return s;
}
for (const N of [1, 10, 50, 200]) {
  // N gate dirantai: sumber -> gate1 -> gate2 -> ... (tiap gate 2 input)
  const src = buatSumber(-2);
  let prev = src;
  const gates = [];
  for (let i = 0; i < N; i++) {
    const g = buatGate(i * 1.0);
    gates.push(g);
    sys.click(prev, { shift: false }); sys.click(g, { shift: false });
    sys.click(prev, { shift: false }); sys.click(g, { shift: false });   // 2 kabel masuk
    prev = g;
  }
  // warm-up
  sys.settleGates();
  const T = 200;
  const t0 = process.hrtime.bigint();
  for (let k = 0; k < T; k++) { sys.setSignal(src, k % 2 === 0); sys.settleGates(); }
  const t1 = process.hrtime.bigint();
  const ms = Number(t1 - t0) / 1e6 / T;
  console.log('N gate =', String(N).padStart(3), '| rata-rata', ms.toFixed(3), 'ms per settle ->', Math.round(1000 / ms), 'Hz');
  // bersihkan
  for (const b of [...gates, src]) { scene.remove(b); blocks.splice(blocks.indexOf(b), 1); }
  sys.clearAllBindings();
}
