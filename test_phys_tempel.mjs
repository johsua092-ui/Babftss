// Regresi 2026-12-15 (perintah pemilik): "semua yang ditempel ke samping harus
// nempel, gak jatuh", celah sangat kecil dimaafkan, NSI dihitung dari hitbox.
// ⚠️ Tiap skenario dijalankan di PROSES BARU: satu dunia Rapier dipakai bersama
// antar-skenario mencemari hasil (terukur: blok "jatuh" padahal di proses bersih
// tertahan).
import { spawnSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';

const ANAK = `
import { initRapierPhysics, ensureBody, stepWorld } from './src/utils/physicsRapier.js';
const THREE = await import('./node_modules/three/build/three.module.js');
class V3 extends THREE.Vector3 {}
globalThis.Vec3 = V3; globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
await initRapierPhysics();
const [dx, dy] = process.argv.slice(2).map(Number);
const buat = (x, y, z, anchored) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial());
  m.userData = { blockSlug: '_default', anchored };
  m.position.set(x, y, z); m.updateMatrixWorld(true);
  ensureBody(m, '_default'); return m;
};
const bawah = buat(0, 2, 0, true);
const atas = buat(dx, 2 + dy, 0, false);
const y0 = atas.position.y, x0 = atas.position.x;
const hist = [];
for (let i = 0; i < 240; i++) {
  stepWorld(THREE, [{ mesh: atas, body: atas.userData.__rapierBody }], 1/60, 0, [{ mesh: bawah }]);
  hist.push(+atas.position.y.toFixed(4));
}
console.log(JSON.stringify({ y: atas.position.y, x: atas.position.x,
  geser: Math.hypot(atas.position.x - x0, atas.position.y - y0),
  nilaiUnik: [...new Set(hist)].length }));
`;

const proses = (dx, dy) => {
  writeFileSync('_anak_tempel.mjs', ANAK);
  const r = spawnSync(process.execPath, ['_anak_tempel.mjs', String(dx), String(dy)], { encoding: 'utf8' });
  try { unlinkSync('_anak_tempel.mjs'); } catch (e) {}
  const baris = (r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
  return baris ? JSON.parse(baris) : { y: NaN, x: NaN };
};

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

// celah MIKRO di atas: tetap ditopang (tidak jatuh)
for (const celah of [0, 0.001, 0.005]) {
  const h = proses(0, 1 + celah);
  ok(h.y > 2.9, 'celah atas ' + celah + ': tidak jatuh (y ' + h.y.toFixed(3) + ')');
}
// MENEMPEL KE SAMPING: tidak jatuh, TIDAK BERGESER, TIDAK BERGETAR
for (const celah of [0, 0.001]) {
  const h = proses(1 + celah, 0);
  ok(h.y > 1.9, 'samping (celah ' + celah + '): tidak jatuh (y ' + h.y.toFixed(3) + ')');
  ok(h.geser < 1e-3, 'samping: tidak bergeser (geser ' + h.geser.toFixed(4) + ')');
  ok(h.nilaiUnik === 1, 'samping: tidak bergetar (nilai y unik ' + h.nilaiUnik + ')');
}
// ── ASSEMBLY SEPERTI ROBLOX (tiru persis) ──
// anchored MENYEBAR ke part yang menempel; tanpa anchored, jatuh bersamaan.
const ANAK2 = `
import { initRapierPhysics, ensureBody, stepWorld } from './src/utils/physicsRapier.js';
const THREE = await import('./node_modules/three/build/three.module.js');
class V3 extends THREE.Vector3 {}
globalThis.Vec3 = V3; globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
await initRapierPhysics();
const buat = (x, y, z, anchored) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial());
  m.userData = { blockSlug: '_default', anchored };
  m.position.set(x, y, z); m.updateMatrixWorld(true);
  ensureBody(m, '_default'); return m;
};
const a1 = buat(0, 5, 0, false), a2 = buat(1, 5, 0, false);
for (let i = 0; i < 300; i++) stepWorld(THREE, [
  { mesh: a1, body: a1.userData.__rapierBody }, { mesh: a2, body: a2.userData.__rapierBody }], 1/60, 0, []);
console.log(JSON.stringify({ y1: a1.position.y, y2: a2.position.y }));
`;
{
  writeFileSync('_anak_tempel2.mjs', ANAK2);
  const r = spawnSync(process.execPath, ['_anak_tempel2.mjs'], { encoding: 'utf8' });
  try { unlinkSync('_anak_tempel2.mjs'); } catch (e) {}
  const baris = (r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
  const h = baris ? JSON.parse(baris) : { y1: NaN, y2: NaN };
  ok(h.y1 < 0.7 && h.y2 < 0.7,
     'assembly tanpa anchored JATUH bersama (y1 ' + h.y1.toFixed(3) + ', y2 ' + h.y2.toFixed(3) + ')');
}

// kontrol: tidak menempel (jauh di samping) -> HARUS jatuh ke lantai
{
  const h = proses(3, 0);
  ok(h.y < 0.7, 'tidak menempel (jarak 3): jatuh ke lantai (y ' + h.y.toFixed(3) + ')');
}

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
