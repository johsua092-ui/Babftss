import * as THREE from 'three';
import { makeLockedDoorGeometry, attachLockedLeaf, getLockedLeaf, stepLockedLeaf, LDR_HINGE_X, LDR_OPEN_ANGLE } from './src/utils/lockedDoor.js';
import { makeCakeMaterials } from './src/utils/blockMaterials.js';

// tiru block aplikasi: mesh bingkai + material vertex color
const frame = new THREE.Mesh(makeLockedDoorGeometry(THREE, 'frame'), makeCakeMaterials(THREE));
frame.userData.blockSlug = 'locked_door';

const leaf = attachLockedLeaf(THREE, frame, 0);
console.log('anak daun terpasang:', !!leaf, '| userData.isLockedDoor:', frame.userData.isLockedDoor);
console.log('pivot child.position.x:', leaf.position.x.toFixed(3), '(harus -1.020)');
leaf.geometry.computeBoundingBox();
const lb = leaf.geometry.boundingBox;
console.log('geo daun lokal setelah translate: x', lb.min.x.toFixed(3), '..', lb.max.x.toFixed(3), '(origin=engsel → 0..2.04)');

// rotasi 0: bbox dunia
function worldBox(m) {
  m.updateMatrixWorld(true);
  const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); g.computeBoundingBox();
  return g.boundingBox;
}
let wb = worldBox(leaf);
console.log('TERTUTUP: z', wb.min.z.toFixed(3), '..', wb.max.z.toFixed(3));

// buka penuh -90° (seperti Door L2)
frame.userData.ld.angle = LDR_OPEN_ANGLE;
frame.userData.ld.target = LDR_OPEN_ANGLE;
leaf.rotation.y = LDR_OPEN_ANGLE;
wb = worldBox(leaf);
console.log('TERBUKA -90°: x', wb.min.x.toFixed(3), '..', wb.max.x.toFixed(3), '| z', wb.min.z.toFixed(3), '..', wb.max.z.toFixed(3));
console.log('→ daun keluar ke +z?', wb.max.z > 0.5 ? 'YA' : 'TIDAK');
console.log('→ sisi engsel tetap di x =', LDR_HINGE_X, '? ', Math.abs(wb.min.x - LDR_HINGE_X) < 0.01 || Math.abs(wb.max.x - LDR_HINGE_X) < 0.01 ? 'YA' : 'TIDAK');

// animasi: 60 langkah harus konvergen ke target
frame.userData.ld.angle = 0; frame.userData.ld.target = LDR_OPEN_ANGLE; leaf.rotation.y = 0;
for (let i = 0; i < 60; i++) stepLockedLeaf(frame);
console.log('setelah 60 frame: angle =', frame.userData.ld.angle.toFixed(4), 'target =', LDR_OPEN_ANGLE.toFixed(4), '| snap:', Math.abs(frame.userData.ld.angle - LDR_OPEN_ANGLE) < 1e-6);

// attach ulang tidak menumpuk
attachLockedLeaf(THREE, frame, 0);
const count = frame.children.filter((c) => c.userData && c.userData.isLockedLeaf).length;
console.log('jumlah anak daun setelah attach 2x:', count, '(harus 1)');

// simulasi clone: attach ke mesh kedua
const clone = new THREE.Mesh(makeLockedDoorGeometry(THREE, 'frame'), makeCakeMaterials(THREE));
attachLockedLeaf(THREE, clone, LDR_OPEN_ANGLE);
const cl = getLockedLeaf(clone);
console.log('clone: punya daun', !!cl, '| rotasi', cl.rotation.y.toFixed(3), '(harus -1.571)');
