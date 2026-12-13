const THREE = await import('./node_modules/three/build/three.module.js');
const G = await import('./src/utils/nsiGate.js');
for (const mode of [{op:'AND',not:false},{op:'OR',not:false},{op:'XOR',not:false},{op:'OR',not:true}]) {
  const top = G.makeGateTopGeometry(THREE, mode.op, mode.not, false);
  top.computeBoundingBox();
  const b = top.boundingBox;
  const tag = mode.op + (mode.not ? '+NOT' : '');
  console.log(tag, 'top bbox x', b.min.x.toFixed(3), '..', b.max.x.toFixed(3),
              ' z', b.min.z.toFixed(3), '..', b.max.z.toFixed(3),
              ' y', b.max.y.toFixed(3));
  const h = G.makeGateHousingGeometry(THREE); h.computeBoundingBox();
  console.log('   cap bbox x', h.boundingBox.min.x.toFixed(3), '..', h.boundingBox.max.x.toFixed(3),
              ' (batas simbol harus di dalam ±0.25)');
}
