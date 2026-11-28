// uji_lightbulb.mjs — NSI L3 #41 "Light Bulb" (bab 256).
// Bukti terukur: bbox TEPAT DB #41, pusat origin (bab 249), winding keluar,
// alpha kaca, registri NSI + nomor urut 41, material tunggal vertex-color.
import * as THREE from 'three';
import { makeLightBulbGeometry, NSI_LB_SIZE } from './src/utils/nsiLightBulb.js';
import { getNsiSize, isNsi, makeNsiGeometry } from './src/utils/blockShapes.js';
import { makeLightBulbMaterials, BLOCK_LIBRARY } from './src/utils/blockMaterials.js';
import { nsiL3No } from './src/utils/nsiL3Order.js';

let fail = 0;
const check = (c, m) => { console.log((c ? '  PASS  ' : '  FAIL  ') + m); if (!c) fail++; };

const g = makeLightBulbGeometry(THREE);
g.computeBoundingBox();
const size = new THREE.Vector3(), ctr = new THREE.Vector3();
g.boundingBox.getSize(size); g.boundingBox.getCenter(ctr);

// 1) bbox PERSIS DB #41 (0.6 x 0.9 x 0.6 studs = 0.3 x 0.45 x 0.3 block)
check(Math.abs(size.x - 0.30) < 1e-6, `bbox X = ${size.x.toFixed(6)} (= 0.6 studs)`);
check(Math.abs(size.y - 0.45) < 1e-6, `bbox Y = ${size.y.toFixed(6)} (= 0.9 studs)`);
check(Math.abs(size.z - 0.30) < 1e-6, `bbox Z = ${size.z.toFixed(6)} (= 0.6 studs)`);
check(Math.abs(ctr.x) + Math.abs(ctr.y) + Math.abs(ctr.z) < 1e-9, `pusat bbox = (0,0,0) — delta ${ctr.toArray().map(v=>v.toFixed(9))}`);

// 2) tidak ada NaN
let nan = 0;
for (const v of g.attributes.position.array) if (!Number.isFinite(v)) nan++;
check(nan === 0, `NaN vertex = ${nan}`);

// 3) alpha per-vertex (kaca < 1, dudukan = 1) + itemSize 4
const col = g.attributes.color;
let aMin = 9, aMax = -9;
for (let i = 3; i < col.array.length; i += 4) { aMin = Math.min(aMin, col.array[i]); aMax = Math.max(aMax, col.array[i]); }
check(col.itemSize === 4, `color itemSize = ${col.itemSize} (RGBA)`);
check(aMin <= 0.62 && aMax > 0.99, `alpha range ${aMin.toFixed(2)}..${aMax.toFixed(2)}`);

// 4) winding menghadap KELUAR — raycast FrontSide dari 6 arah
const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.FrontSide, vertexColors: true, transparent: true }));
mesh.updateMatrixWorld(true);
const rc = new THREE.Raycaster();
let hits = 0;
for (const d of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
  rc.set(new THREE.Vector3(...d).multiplyScalar(2), new THREE.Vector3(...d).negate());
  if (rc.intersectObject(mesh, false).length) hits++;
}
check(hits === 6, `raycast keluar 6 arah = ${hits}/6`);

// 5) registri NSI
const sz = getNsiSize('light_bulb');
check(isNsi('light_bulb') === true, 'isNsi(light_bulb) = true');
check(sz[0] === NSI_LB_SIZE[0] && sz[1] === NSI_LB_SIZE[1] && sz[2] === NSI_LB_SIZE[2], `getNsiSize = ${sz.join(' x ')}`);
check(!!makeNsiGeometry(THREE, 'light_bulb'), 'makeNsiGeometry(light_bulb) menghasilkan geometri');

// 6) BLOCK_LIBRARY + nomor database
const def = BLOCK_LIBRARY.find((d) => d.slug === 'light_bulb');
check(!!def, 'entry BLOCK_LIBRARY ada');
check(def && def.nsiLevel === 3, `nsiLevel = ${def && def.nsiLevel} (LEVEL 3)`);
check(def && def.nsiL3No === 41, `nsiL3No = ${def && def.nsiL3No} (DB #41)`);
check(nsiL3No('Light Bulb') === 41, `nsiL3No('Light Bulb') = ${nsiL3No('Light Bulb')}`);

// 7) material: TUNGGAL (bukan array) + vertexColors + transparent + depthWrite
// Catatan: makeBlockMaterial memuat TextureLoader (butuh document) -> di Node
// kita uji fungsi materialnya langsung; jalur dispatcher diverifikasi di build
// + browser (pola bab 70 #20 / uji Node tanpa DOM).
const mats = makeLightBulbMaterials(THREE);
check(Array.isArray(mats) && mats.length === 2, 'material ARRAY 2 grup (glass + dudukan)');
const mg = Array.isArray(mats) ? mats[0] : null;
const mb = Array.isArray(mats) ? mats[1] : null;
check(mg && mg.vertexColors === true && mg.transparent === true, 'glass: vertexColors + transparent');
check(mg && mg.depthWrite === false, 'glass: depthWrite false');
check(mb && mb.transparent === false && mb.opacity === 1.0, 'DUDUKAN: transparan 0 (opaque penuh)');
check(mb && mb.depthWrite === true, 'DUDUKAN: depthWrite true (padat)');
check(mb && mb.vertexColors === true, 'DUDUKAN: vertexColors true (navy tetap)');
const groups = g.groups || [];
check(groups.length === 2 && groups[0].materialIndex === 0 && groups[1].materialIndex === 1,
  'geometry groups = ' + groups.map(x => x.materialIndex).join(','));
const sumIdx = groups.reduce((a, x) => a + x.count, 0);
check(sumIdx === g.index.count, 'groups menutup semua index (' + sumIdx + '/' + g.index.count + ')');

console.log(`\nRESULT ${fail === 0 ? 'SEMUA LULUS' : fail + ' FAIL'} — ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
