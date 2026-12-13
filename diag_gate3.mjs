const THREE = await import('./node_modules/three/build/three.module.js');
const G = await import('./src/utils/nsiGate.js');
const g = G.makeGateTopGeometry(THREE, 'AND', false, false);
g.computeBoundingBox();
const b = g.boundingBox;
console.log('bbox', b.min.toArray().map(v=>v.toFixed(3)), b.max.toArray().map(v=>v.toFixed(3)));
const p = g.getAttribute('position');
let mx = -9, mn = 9;
for (let i = 0; i < p.count; i++) { mx = Math.max(mx, p.getX(i)); mn = Math.min(mn, p.getX(i)); }
console.log('x range', mn.toFixed(3), mx.toFixed(3));
// baris untuk x > 0.25
for (let i = 0; i < p.count; i++) {
  if (p.getX(i) > 0.26) { console.log('di luar:', p.getX(i).toFixed(3), p.getY(i).toFixed(3), p.getZ(i).toFixed(3)); break; }
}
