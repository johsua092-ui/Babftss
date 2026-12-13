import * as THREE from './node_modules/three/build/three.module.js';
const G = await import('./src/utils/nsiGate.js');
const T = 300;
for (const [nama, fn] of [
  ['housing', () => G.makeGateHousingGeometry(THREE)],
  ['top AND off', () => G.makeGateTopGeometry(THREE, 'AND', false, false)],
  ['top OR+NOT on', () => G.makeGateTopGeometry(THREE, 'OR', true, true)],
  ['full AND off', () => G.makeGateGeometry(THREE, { op: 'AND', not: false }, false)],
]) {
  fn();
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < T; i++) fn();
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / T;
  console.log(nama.padEnd(16), ms.toFixed(3), 'ms  ->', Math.round(1000 / ms), 'per detik');
}
