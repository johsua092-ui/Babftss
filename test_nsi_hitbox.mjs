// ATURAN MUTLAK PEMILIK (2026-12-15): hitbox NSI harus ngepress ukuran bloknya,
// dan untuk NSI level 3: HITBOX FISIKA WAJIB = BENTUK YANG TERLIHAT
// ("ikut bentuk yang terlihat aja dulu, nanti user kaget kalau gak sama dengan
//  apa yang dilihatnya! begitu juga dengan NSI level 3 mendatang!").
// Audit SEMUA NSI (level 1-3) supaya tidak ada yang terlewat di masa depan.
import * as BS from './src/utils/blockShapes.js';
import * as LV from './src/utils/nsiLever.js';
import * as NBS from './src/utils/nsiBigSwitch.js';
import * as SB from './src/utils/nsiSoccerBall.js';
import { BLOCK_LIBRARY } from './src/utils/blockMaterials.js';
const THREE = await import('./node_modules/three/build/three.module.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const nsiLib = BLOCK_LIBRARY.filter((b) => b.nsi);
const terdaftar = new Set(BS.NSI_SLUGS);
ok(nsiLib.every((b) => terdaftar.has(b.slug)),
   'semua NSI di BLOCK_LIBRARY terdaftar di NSI_SLUGS (' + nsiLib.length + ')');

// Daftar ukuran yang SENGAJA beda antara NSI_SIZES (resmi) dan geometri.
// Setiap entri harus punya ALASAN. Menambah entri = keputusan pemilik.
const BEDA_DISENGAJA = {
  mast: 'tiang bendera lebih lebar dari plafon', torch: 'obor: SIZES tinggi penuh, geo api', candle: 'lilin', flag: 'kain tipis',
  plushie1: 'boneka', plushie2: 'boneka', plushie3: 'boneka', plushie4: 'boneka',
  switch: 'SW_BBOX khusus (bab 254): geometri housing saja',
  delay: 'jam pasir', button: 'tombol',
};

for (const level of [1, 2, 3]) {
  const daftar = nsiLib.filter((b) => b.nsiLevel === level).map((b) => b.slug);
  for (const slug of daftar) {
    const geo = BS.makeNsiGeometry(THREE, slug);
    ok(!!geo, 'level ' + level + ' ' + slug + ': geometri ada');
    if (!geo) continue;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const fisik = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
    ok(fisik.every((v) => v > 0), 'level ' + level + ' ' + slug + ': bbox positif');
    const resmi = BS.getNsiSize(slug);
    const sel = Math.max(...fisik.map((v, i) => Math.abs(v - resmi[i])));
    if (sel > 0.01) {
      ok(!!BEDA_DISENGAJA[slug],
         'level ' + level + ' ' + slug + ': resmi vs geometri beda ' + sel.toFixed(3) +
         ' TANPA alasan tercatat (tambahkan ke BEDA_DISENGAJA bila disengaja)');
    }
  }
}

// ── ATURAN MUTLAK LEVEL 3: hitbox fisika = bentuk TERLIHAT ──
// Modul NSI yang bentuknya punya bagian menonjol WAJIB menulis
// userData.__hitboxSize = ukuran TERLIHAT. NSI level 3 baru yang lupa = FAIL.
// NSI level 3 yang SELURUH bentuk terlihatnya memang mesh utama (tidak ada
// bagian menonjol) - collider = mesh utama SUDAH = yang terlihat.
const NO_MODUL = new Set(['gate', 'display_block', 'glue', 'delay', 'button', 'sensor_block',
  'switch', 'locked_door', 'light_bulb']);
for (const b of nsiLib.filter((x) => x.nsiLevel === 3)) {
  const m = new THREE.Mesh(BS.makeNsiGeometry(THREE, b.slug), new THREE.MeshBasicMaterial());
  m.userData = { blockSlug: b.slug, anchored: true };
  try { if (b.slug === 'lever') LV.attachLeverParts(THREE, m, false); } catch (e) {}
  try { if (b.slug === 'big_switch') NBS.attachBigSwitchParts(THREE, m, false); } catch (e) {}
  try { if (b.slug === 'soccer_ball') SB.attachSoccerBall(THREE, m); } catch (e) {}
  m.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(m);
  const sz = new THREE.Vector3(); bb.getSize(sz);
  const hb = m.userData.__hitboxSize;
  if (hb) {
    ok(hb[0] >= sz.x - 0.01 && hb[1] >= sz.y - 0.01 && hb[2] >= sz.z - 0.01,
       'level 3 ' + b.slug + ': hitbox fisika ' + hb.map((v) => +v.toFixed(3)) +
       ' MENUTUPI bentuk terlihat ' + [sz.x, sz.y, sz.z].map((v) => +v.toFixed(3)));
  } else {
    ok(NO_MODUL.has(b.slug),
       'level 3 ' + b.slug + ': tidak ada __hitboxSize -> collider = mesh utama. ' +
       'Bila bentuknya punya bagian menonjol, WAJIB set __hitboxSize = yang terlihat');
  }
}

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
