import * as THREE from 'three';
import { makeLockedDoorGeometry } from './src/utils/lockedDoor.js';
const g = makeLockedDoorGeometry(THREE);
const p = g.getAttribute('position');
const c = g.getAttribute('color');
g.computeBoundingBox();
const sz = g.boundingBox.getSize(new THREE.Vector3());
console.log('size:', sz.x.toFixed(3), sz.y.toFixed(3), sz.z.toFixed(3));
console.log('TRI:', p.count / 3);

// 1) winding per-sisi bingkai
let failF = 0, totF = 0, failB = 0, totB = 0;
for (let i = 0; i < p.count; i += 3) {
  const az = p.getZ(i);
  if (Math.abs(Math.abs(az) - 0.125) >= 0.002) continue;
  const ax = p.getX(i), ay = p.getY(i);
  const bx = p.getX(i + 1), by = p.getY(i + 1);
  const cx = p.getX(i + 2), cy = p.getY(i + 2);
  const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (az > 0) { totF++; if (nz < 0) failF++; } else { totB++; if (nz > 0) failB++; }
}
console.log('bingkai depan: total', totF, 'gagal', failF, '| belakang: total', totB, 'gagal', failB);

// 2) winding pelat belakang (dot normal, centroid - pusat bagian > 0)
let failP = 0, totP = 0;
for (let i = 0; i < p.count; i += 3) {
  let inPlate = 0, zNeg = 0;
  for (let k = 0; k < 3; k++) {
    const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
    if (x > 0.30 && x < 0.68 && y > -0.78 && y < -0.32) inPlate++;
    if (z < 0) zNeg++;
  }
  if (inPlate === 3 && zNeg === 3) {
    totP++;
    const ax = p.getX(i), ay = p.getY(i), az = p.getZ(i);
    const bx = p.getX(i + 1), by = p.getY(i + 1), bz = p.getZ(i + 1);
    const cx = p.getX(i + 2), cy = p.getY(i + 2), cz = p.getZ(i + 2);
    const u = [bx - ax, by - ay, bz - az], v = [cx - ax, cy - ay, cz - az];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const cen = [(ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3];
    const d = [cen[0] - 0.49, cen[1] + 0.55, cen[2] + 0.085];
    if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) failP++;
  }
}
console.log('pelat belakang: total', totP, 'gagal', failP);

// 3) sisi tebal daun = hitam #101010 (linear 0.005 ±shade)
let sideTot = 0, sideNonBlack = 0;
const DX = 1.020, DZ = 0.075;
for (let i = 0; i < p.count; i += 3) {
  let onSide = 0, ny = 0;
  let xSum = 0, zSum = 0;
  for (let k = 0; k < 3; k++) {
    const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
    xSum += Math.abs(x); zSum += z;
    if (Math.abs(Math.abs(x) - DX) < 0.004 && Math.abs(z) <= DZ + 0.002 && y > -1.75 && y < 1.40) onSide++;
  }
  if (onSide === 3) {
    sideTot++;
    if (c.getX(i) > 0.06) sideNonBlack++;   // hitam linear ≈0.005; selain itu >0.06
  }
}
console.log('muka samping daun (tebal): total', sideTot, 'bukan-hitam', sideNonBlack);

// 4) NaN
let nan = 0;
for (let i = 0; i < p.count; i++) if (!isFinite(p.getX(i)) || !isFinite(p.getY(i)) || !isFinite(p.getZ(i))) nan++;
console.log('NaN:', nan);
