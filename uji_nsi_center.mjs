// uji_nsi_center.mjs — GATE PERMANEN bab 257 (kejadian KEDUA gizmo melenceng).
// Semua geometri NSI WAJIB bbox-center == origin (gizmo tepat di tengah).
// Jalankan SEBELUM ACC/push item NSI apa pun. Exit 1 = ada item offset.
import * as THREE from 'three';
import { NSI_SLUGS, makeNsiGeometry } from './src/utils/blockShapes.js';

let bad = [];
for (const slug of NSI_SLUGS) {
  let g = null;
  try { g = makeNsiGeometry(THREE, slug); } catch (e) { bad.push([slug, 'ERR ' + e.message]); continue; }
  if (!g) { bad.push([slug, 'null']); continue; }
  g.computeBoundingBox();
  const c = new THREE.Vector3();
  g.boundingBox.getCenter(c);
  if (Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) > 1e-6) {
    bad.push([slug, c.toArray().map((v) => v.toFixed(3)).join(',')]);
  }
}
console.log('total NSI:', NSI_SLUGS.length);
if (bad.length) {
  console.log('OFFSET ' + bad.length + ':');
  for (const [s, d] of bad) console.log('  ' + s + ' -> ' + d);
  process.exit(1);
}
console.log('SEMUA CENTER OK — 48/48 (gizmo tepat di tengah)');
