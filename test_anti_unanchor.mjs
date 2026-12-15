// SISTEM ANTI UNANCHOR (permintaan pemilik 2026-12-15):
// "bila sedikit saja block anchored nyentuh block unanchored -> block TETAP DIAM.
//  Baru ketika terdeteksi GAP sekecil berapapun -> mode unanchored, fisika masuk."
// Tiap skenario proses baru (satu dunia Rapier antar-skenario mencemari hasil).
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
const kasus = process.argv[2];
const buat = (x, y, z, anchored) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial());
  m.userData = { blockSlug: '_default', anchored };
  m.position.set(x, y, z); m.updateMatrixWorld(true);
  ensureBody(m, '_default'); return m;
};
const langkah = (entries, statics, n) => {
  for (let i = 0; i < n; i++) stepWorld(THREE, entries, 1/60, 0, statics);
};
const hasil = {};
if (kasus === 'rantai') {
  // A anchored (0,2) - B (1,2) - C (2,2), B dan C unanchored.
  const A = buat(0, 2, 0, true), B = buat(1, 2, 0, false), C = buat(2, 2, 0, false);
  langkah([{ mesh: B, body: B.userData.__rapierBody }, { mesh: C, body: C.userData.__rapierBody }], [{ mesh: A }], 240);
  hasil.B = B.position.y; hasil.C = C.position.y;
} else if (kasus === 'penyanggaDihapus') {
  // A anchored - B unanchored; setelah 120 frame A DIHAPUS dari statics.
  const A = buat(0, 2, 0, true), B = buat(1, 2, 0, false);
  langkah([{ mesh: B, body: B.userData.__rapierBody }], [{ mesh: A }], 120);
  hasil.sebelum = B.position.y;
  langkah([{ mesh: B, body: B.userData.__rapierBody }], [], 180);
  hasil.sesudah = B.position.y;
} else if (kasus === 'gap') {
  // A anchored - B unanchored dengan GAP mikro (0.2 > LENGKET 0.15)
  const A = buat(0, 2, 0, true), B = buat(1.2, 2, 0, false);
  langkah([{ mesh: B, body: B.userData.__rapierBody }], [{ mesh: A }], 240);
  hasil.B = B.position.y;
} else if (kasus === 'gapKecil') {
  // ATURAN MUTLAK PEMILIK (2026-12-15): hitbox harus ngepress ukuran blok.
  // Gap 0.05 blok = TIDAK bersentuhan -> TIDAK boleh dianggap nempel -> jatuh.
  const A = buat(0, 2, 0, true), B = buat(1.05, 2, 0, false);
  langkah([{ mesh: B, body: B.userData.__rapierBody }], [{ mesh: A }], 240);
  hasil.B = B.position.y;
}
console.log(JSON.stringify(hasil));
`;

const proses = (kasus) => {
  writeFileSync('_anak_anti.mjs', ANAK);
  const r = spawnSync(process.execPath, ['_anak_anti.mjs', kasus], { encoding: 'utf8' });
  try { unlinkSync('_anak_anti.mjs'); } catch (e) {}
  const baris = (r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
  if (!baris) { console.log('ANAK GAGAL', kasus, (r.stderr || '').slice(0, 400)); return {}; }
  return JSON.parse(baris);
};

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const rantai = proses('rantai');
ok(rantai.B > 1.9, 'rantai: B tetap diam (y ' + (rantai.B || 0).toFixed(3) + ')');
ok(rantai.C > 1.9, 'rantai: C tetap diam lewat B (y ' + (rantai.C || 0).toFixed(3) + ')');

const pd = proses('penyanggaDihapus');
ok(pd.sebelum > 1.9, 'penyangga ada: B diam (y ' + (pd.sebelum || 0).toFixed(3) + ')');
ok(pd.sesudah < 0.7, 'penyangga DIHAPUS: B jatuh (y ' + (pd.sesudah || 0).toFixed(3) + ')');

const gap = proses('gap');
ok(gap.B < 0.7, 'gap 0.2 (lebih dari batas nempel): jatuh (y ' + (gap.B || 0).toFixed(3) + ')');

const gk = proses('gapKecil');
ok(gk.B < 0.7, 'gap 0.05 (tidak bersentuhan): JATUH, tidak melayang (y ' + (gk.B || 0).toFixed(3) + ')');

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
