const THREE = await import('./node_modules/three/build/three.module.js');
const G = await import('./src/utils/nsiGate.js');
const g = G.makeGateHousingGeometry(THREE);
g.computeBoundingBox();
const b = g.boundingBox;
console.log('housing bbox x', b.min.x.toFixed(3), '..', b.max.x.toFixed(3), '| y', b.min.y.toFixed(3), '..', b.max.y.toFixed(3), '| z', b.min.z.toFixed(3), '..', b.max.z.toFixed(3));
// kaki di z=±0.19: ukur rentang x tiap kaki pada muka bawah
const pos = g.getAttribute('position');
const xs = new Set();
for (let i = 0; i < pos.count; i++) {
  const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
  if (y < -0.18 && Math.abs(z) > 0.14) xs.add(x.toFixed(3));
}
console.log('x unik di kaki:', [...xs].sort());
