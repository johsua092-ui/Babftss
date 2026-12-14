// Uji Glue: bbox tepat 1 blok & terpusat, geometri valid, dan aturan
// "sekali pakai": sinyal ON berulang / klik berkali-kali hanya memicu SEKALI.
const THREE = await import('./node_modules/three/build/three.module.js');
const G = await import('./src/utils/nsiGlue.js');
const { ConvexGeometry } = await import('./node_modules/three/examples/jsm/geometries/ConvexGeometry.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

ok(JSON.stringify(G.NSI_GLUE_SIZE) === '[1,1,1]', 'ukuran 1x1x1 blok (= 2x2x2 studs)');

// ── geometri ──
{
  const geo = G.makeGlueGeometry(THREE, (pts) => new ConvexGeometry(pts));
  geo.computeBoundingBox();
  const s = new THREE.Vector3(), c = new THREE.Vector3();
  geo.boundingBox.getSize(s); geo.boundingBox.getCenter(c);
  ok(Math.abs(s.x - 1) < 1e-6 && Math.abs(s.y - 1) < 1e-6 && Math.abs(s.z - 1) < 1e-6,
     'bbox = 1x1x1 (dapat ' + s.toArray().map(v => v.toFixed(3)) + ')');
  ok(c.length() < 1e-6, 'terpusat di origin');
  const p = geo.getAttribute('position');
  let nan = 0;
  for (let i = 0; i < p.count * 3; i++) if (!isFinite(p.array[i])) nan++;
  ok(nan === 0, 'NaN 0 (dapat ' + nan + ')');
  ok(!!geo.getAttribute('color'), 'punya atribut color');
  ok(p.count / 3 > 20, 'cukup banyak segitiga (' + (p.count / 3) + ')');
  // ⚠️ KEDAP-AIR (pemilik: "bolong bolong"): tiap rusuk dipakai TEPAT 2 segitiga.
  const kunci = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(5)).join(',');
  const rusuk = new Map();
  for (let i = 0; i < p.count; i += 3) {
    const t = [kunci(i), kunci(i+1), kunci(i+2)];
    for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k+1)%3];
      const r = a < b ? a + '|' + b : b + '|' + a;
      rusuk.set(r, (rusuk.get(r) || 0) + 1);
    }
  }
  const buka = [...rusuk.values()].filter(n => n !== 2).length;
  ok(buka === 0, 'kedap-air: rusuk terbuka = 0 (dapat ' + buka + ')');
}

// ── sekali pakai ──
{
  const blk = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  blk.userData = {};
  G.attachGlueParts(THREE, blk, (pts) => new ConvexGeometry(pts));
  ok(blk.userData.isGlue === true, 'blok bertanda isGlue');
  ok(G.mulaiHilangGlue(THREE, blk, { now: 0 }) === true, 'sinyal ON pertama -> mulai hilang');
  ok(G.mulaiHilangGlue(THREE, blk, { now: 50 }) === false, 'sinyal ON kedua -> DIABAIKAN (tidak dobel)');
  ok(G.mulaiHilangGlue(THREE, blk, { now: 90 }) === false, 'klik setelahnya -> DIABAIKAN juga');
  // pemilik: hilang LANGSUNG (seperti delete), bukan mengecil
  // tanpa fungsi delete dari app -> cadangan menyembunyikan
  ok(G.stepGlue(THREE, blk, 0) === 'hilang', 'frame pertama setelah sinyal = LANGSUNG hilang');
  ok(blk.scale.x === 1, 'skala TIDAK diubah (tidak mengecil): ' + blk.scale.x);
  // dengan fungsi delete dari app -> benar-benar DIHAPUS (bukan disembunyikan)
  const blk2 = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  blk2.userData = {};
  G.attachGlueParts(THREE, blk2, (pts) => new ConvexGeometry(pts));
  let dihapus = 0;
  blk2.userData.glue.__hapus = (b) => { dihapus++; b.userData.glue.hapusNyata = true; };
  G.mulaiHilangGlue(THREE, blk2, { now: 0 });
  ok(G.stepGlue(THREE, blk2, 0) === 'dihapus', 'memakai jalur DELETE app bila tersedia');
  ok(dihapus === 1, 'fungsi delete dipanggil TEPAT SEKALI (' + dihapus + ')');
  ok(blk2.userData.glue.__hapus === null, 'fungsi delete dilepas setelah dipakai (sekali pakai)');
  ok(blk.visible === false, 'blok disembunyikan (seperti dihapus)');
}

// ── CAT + UNDO/REDO: warna cat WAJIB tersimpan di state blok, bukan hanya
//    di material (material dibangun ulang saat undo -> cat hilang).
{
  const blk = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  blk.userData = {};
  G.attachGlueParts(THREE, blk, (pts) => new ConvexGeometry(pts));
  G.paintGlue(THREE, blk, '#ff8800');
  ok(blk.userData.glue.warna === '#ff8800', 'cat disimpan di state blok (tahan rebuild)');
  ok('#' + blk.material.color.getHexString() === '#ff8800', 'material ikut berubah');
  // simulasi undo: material BARU (seperti restoreState), lalu terapkan ulang
  blk.material = new THREE.MeshBasicMaterial();
  G.paintGlue(THREE, blk, blk.userData.glue.warna);
  ok('#' + blk.material.color.getHexString() === '#ff8800', 'undo/redo: cat kembali PENUH setelah material dibangun ulang');
}

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
