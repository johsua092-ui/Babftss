// Regresi 2026-12-15 (KRITIS): undo/redo pada Delay TIDAK boleh menghapus
// kaca jam pasir atau melumpuhkan Delay.
// Akar bug: attachDelayParts MENIMPA seluruh userData.dl dengan objek baru
// (delaySec kembali 1) dan Delay tidak punya data di snapshot.
const THREE = await import('./node_modules/three/build/three.module.js');
const D = await import('./src/utils/nsiDelay.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const blk = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
blk.userData = { blockSlug: 'delay' };

// 1) pasang pertama kali
D.attachDelayParts(THREE, blk, false);
ok(!!blk.userData.dl, 'userData.dl terbentuk');
const kacaAwal = blk.children.filter((c) => c.userData && c.userData.isDelayGlass).length;
ok(kacaAwal > 0, 'kaca jam pasir ADA setelah pasang pertama (' + kacaAwal + ')');

// 2) user mengubah Delay Time & mode legacy
blk.userData.dl.delaySec = 3;
blk.userData.dl.legacy = true;
blk.userData.dl.legacyLevel = true;

// 3) UNDO/REDO: app membangun ulang bagian (inilah yang dulu merusak)
D.attachDelayParts(THREE, blk, false);
ok(blk.userData.dl.delaySec === 3, 'delaySec TETAP 3 setelah rebuild (dapat ' + blk.userData.dl.delaySec + ')');
ok(blk.userData.dl.legacy === true, 'mode legacy tetap');
ok(blk.userData.dl.legacyLevel === true, 'legacyLevel tetap');
const kacaUndo = blk.children.filter((c) => c.userData && c.userData.isDelayGlass).length;
ok(kacaUndo > 0, 'kaca jam pasir TETAP ADA setelah undo (' + kacaUndo + ')');

// 4) Delay masih bisa menerima sinyal: ON lalu OFF harus mengubah state
D.setDelayState(THREE, blk, true);
ok(blk.userData.dl.on === true && blk.userData.dl.capturing === true, 'masih bisa menampung sinyal (ON)');
D.setDelayState(THREE, blk, false);
ok(blk.userData.dl.on === false, 'masih bisa melepas sinyal (OFF)');
ok(blk.userData.dl.delaySec === 3, 'delaySec tidak rusak oleh sinyal');

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
