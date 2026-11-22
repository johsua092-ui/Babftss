import * as THREE from 'three';
import { makeLockedDoorGeometry, attachLockedLeaf, getLockedLeaf, LDR_OPEN_ANGLE } from './src/utils/lockedDoor.js';
import { makeCakeMaterials } from './src/utils/blockMaterials.js';

const tri = (g) => g.getAttribute('position').count / 3;

// ── RED: jalur LAMA (place memakai 'full') → daun menyatu + daun anak
const oldBlock = new THREE.Mesh(makeLockedDoorGeometry(THREE, 'full'), makeCakeMaterials(THREE));
attachLockedLeaf(THREE, oldBlock, LDR_OPEN_ANGLE);
let oldTotal = tri(oldBlock.geometry);
oldBlock.children.forEach((c) => { if (c.userData.isLockedLeaf) oldTotal += tri(c.geometry); });
console.log('LAMA (full + anak): tri', oldTotal, '→ 2 daun (bug)');

// ── GREEN: jalur BARU (place memakai 'frame') → hanya 1 daun (anak)
const newBlock = new THREE.Mesh(makeLockedDoorGeometry(THREE, 'frame'), makeCakeMaterials(THREE));
attachLockedLeaf(THREE, newBlock, LDR_OPEN_ANGLE);
let newTotal = tri(newBlock.geometry);
const kids = newBlock.children.filter((c) => c.userData.isLockedLeaf);
kids.forEach((c) => { newTotal += tri(c.geometry); });
console.log('BARU (frame + anak): tri', newTotal, '| anak daun:', kids.length);
console.log('target: 472 + 396 = 868 →', newTotal === 868 ? 'PASS' : 'FAIL');

// geometri bingkai TIDAK boleh mengandung daun (tidak ada vertex di z ±0.099)
const p = newBlock.geometry.getAttribute('position');
let leafVerts = 0;
for (let i = 0; i < p.count; i++) {
  const z = Math.abs(p.getZ(i));
  if (z > 0.126) leafVerts++;
}
console.log('vertex bingkai di luar tebal bingkai (|z|>0.126):', leafVerts, '(harus 0)');

// daun anak: bbox lokal 0..2.04 setelah translate, rotasi terbuka
const leaf = getLockedLeaf(newBlock);
leaf.geometry.computeBoundingBox();
const lb = leaf.geometry.boundingBox;
console.log('daun anak bbox lokal: x', lb.min.x.toFixed(3), '..', lb.max.x.toFixed(3), '| y', lb.min.y.toFixed(2), '..', lb.max.y.toFixed(2));
console.log('rotasi daun:', leaf.rotation.y.toFixed(3), '(harus -1.571)');
