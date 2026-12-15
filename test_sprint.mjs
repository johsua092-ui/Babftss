// Regresi fitur LARI (permintaan pemilik 2026-12-15): maju + tahan SHIFT = lari.
const THREE = await import('./node_modules/three/build/three.module.js');
const AV = await import('./src/utils/avatarController.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const buat = () => {
  const av = AV.createHumanoidAvatar(THREE, '#3498db', null);
  av.position.set(0, 0, 0);
  av.userData.walkSpeed = 10;
  return av;
};
const kamera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
// Stub controls minimal (app memakai OrbitControls asli; di sini hanya target/update).
const controls = { target: new THREE.Vector3(), update: () => {}, enabled: true };
kamera.position.set(0, 3, -5);
kamera.lookAt(0, 2, 0);
const keysDasar = { w: true, a: false, s: false, d: false, q: false, e: false, shift: false, space: false };

// 1) jalan biasa 1 detik
const av1 = buat();
const k1 = { ...keysDasar };
for (let i = 0; i < 60; i++) AV.updateAvatarPhysics(av1, k1, 1 / 60, 0, kamera, controls, 0, null, [], null);
const jarakJalan = Math.hypot(av1.position.x, av1.position.z);
// 2) lari (shift) 1 detik
const av2 = buat();
const k2 = { ...keysDasar, shift: true };
for (let i = 0; i < 60; i++) AV.updateAvatarPhysics(av2, k2, 1 / 60, 0, kamera, controls, 0, null, [], null);
const jarakLari = Math.hypot(av2.position.x, av2.position.z);

ok(av2.userData.sprint === true, 'shift+maju -> state sprint aktif');
ok(av1.userData.sprint === false, 'tanpa shift -> tidak sprint');
ok(jarakLari > jarakJalan * 1.5, 'lari lebih jauh dari jalan (' + jarakLari.toFixed(2) + ' vs ' + jarakJalan.toFixed(2) + ')');
// Postur striker (permintaan pemilik 2026-12-16): bungkuk diterapkan ke SELURUH
// badan (avatar.rotation.x), bukan torso. Terukur target 15 derajat.
ok(Math.abs(av2.rotation.x) > 0.05, 'badan membungkuk ke depan saat lari (' + av2.rotation.x.toFixed(3) + ')');
ok(Math.abs(av2.rotation.x * 180 / Math.PI - 15) < 1.0, 'bungkuk ~15 derajat (' + (av2.rotation.x * 180 / Math.PI).toFixed(2) + ')');

// 3) shift saat diam -> tidak sprint
const av3 = buat();
const k3 = { ...keysDasar, w: false, shift: true };
for (let i = 0; i < 30; i++) AV.updateAvatarPhysics(av3, k3, 1 / 60, 0, kamera, controls, 0, null, [], null);
ok(!av3.userData.sprint, 'shift saat DIAM -> tidak sprint');

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
