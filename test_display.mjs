// Uji Display Block versi SHADER: grid tidak lagi di geometri, jadi yang
// dibuktikan = geometri kubus tepat 1 blok, dan grid dihitung di ruang DUNIA
// dari modelMatrix (skala apa pun, termasuk satu sumbu) tanpa rebuild.
const THREE = await import('./node_modules/three/build/three.module.js');
const D = await import('./src/utils/nsiDisplay.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

ok(JSON.stringify(D.NSI_DISPLAY_SIZE) === '[1,1,1]', 'ukuran default 1x1x1 blok (= 2x2x2 studs, database #47)');
ok(D.DISP_PITCH === 0.25, 'pitch ubin 0.25 blok = 0.5 studs (TETAP)');

// ── geometri: kubus tepat 1 blok, terpusat ──
{
  const g = D.makeDisplayGeometry(THREE);
  g.computeBoundingBox();
  const s = new THREE.Vector3(); g.boundingBox.getSize(s);
  const c = new THREE.Vector3(); g.boundingBox.getCenter(c);
  ok(Math.abs(s.x - 1) < 1e-6 && Math.abs(s.y - 1) < 1e-6 && Math.abs(s.z - 1) < 1e-6,
     'bbox = 1x1x1 blok (dapat ' + s.toArray().map(v => v.toFixed(3)) + ')');
  ok(c.length() < 1e-6, 'terpusat di origin');
}

// ── material shader: uniform grid ──
{
  const m = D.makeDisplayMaterial(THREE, {});
  ok(m && m.userData.isDisplayMaterial, 'material Display bertanda');
  const u = m.userData.uniformsDisplay;
  ok(u.uPitch.value === 0.25, 'uniform pitch = 0.25');
  ok(u.uSeamHalf.value > 0 && u.uSeamHalf.value < 0.01, 'uniform seam tipis (' + u.uSeamHalf.value + ')');
  ok(/modelMatrix/.test(m.vertexShader), 'skala dibaca dari modelMatrix (selalu skala frame itu)');
  ok(/fract/.test(m.fragmentShader), 'grid dihitung prosedural (fract) di shader');
}

// ── skenario atasan ──
const buat = (id) => {
  const m = new THREE.Mesh(D.makeDisplayGeometry(THREE), new THREE.MeshBasicMaterial());
  m.userData = {}; m.uuid = id; return m;
};
const sumberMerah = { uuid: 'lvr-merah', material: new THREE.MeshBasicMaterial(), userData: {} };
sumberMerah.material.userData = { paintColor: '#ff0000' };
const sumberBiru = { uuid: 'lvr-biru', material: new THREE.MeshBasicMaterial(), userData: {} };
sumberBiru.material.userData = { paintColor: '#0000ff' };

// skenario 2: mode biasa = sinyal singkat, permanen walau sumber OFF
{
  const d = buat('d2');
  D.attachDisplayParts(THREE, d, {});
  D.terimaSinyalDisplay(THREE, d, true, sumberMerah, 0, { urutan: 1 });
  ok(d.userData.display.warna === '#ff0000', 'mode biasa: salin merah saat ON');
  D.terimaSinyalDisplay(THREE, d, false, sumberMerah, 100, { urutan: 1 });
  ok(d.userData.display.warna === '#ff0000', 'mode biasa: TETAP merah setelah sumber OFF (permanen)');
  D.terimaSinyalDisplay(THREE, d, true, sumberBiru, 200, { urutan: 2 });
  ok(d.userData.display.warna === '#0000ff', 'mode biasa: sumber biru ON -> biru permanen');
}

// skenario 1: banyak sumber ON bersamaan -> yang tersambung PERTAMA menang
{
  const d = buat('d1');
  D.attachDisplayParts(THREE, d, {});
  // aturan atasan: yang TERSAMBUNG PERTAMA (urutan terkecil) yang disalin,
  // jadi merah (kabel ke-1) menang walau biru ON lebih dulu secara waktu.
  D.terimaSinyalDisplay(THREE, d, true, sumberBiru, 0, { urutan: 2 });
  D.terimaSinyalDisplay(THREE, d, true, sumberMerah, 10, { urutan: 1 });
  ok(d.userData.display.warna === '#ff0000',
     'skenario 1: sumber tersambung PERTAMA (urutan 1) menang; dapat ' + d.userData.display.warna);
  // dan sebaliknya: sumber urutan besar TIDAK boleh menimpa yang urutan kecil
  D.terimaSinyalDisplay(THREE, d, true, sumberBiru, 20, { urutan: 2 });
  ok(d.userData.display.warna === '#ff0000',
     'skenario 1: sumber urutan besar tidak menimpa; tetap ' + d.userData.display.warna);
}

// skenario 3: Additive = campuran aditif selama ON, OFF -> hitam
{
  const d = buat('d3');
  D.attachDisplayParts(THREE, d, {});
  D.setDisplayAdditive(THREE, d, true, 0);
  D.terimaSinyalDisplay(THREE, d, true, sumberMerah, 10, { urutan: 1 });
  D.terimaSinyalDisplay(THREE, d, true, sumberBiru, 20, { urutan: 2 });
  const hex = '#' + d.userData.display.uniforms.uTile.value.getHexString();
  ok(hex === '#ff00ff', 'additive: merah + biru = magenta (dapat ' + hex + ')');
  ok(D.campurAditif(['#ff0000', '#0000ff']) === '#ff00ff', 'campurAditif merah+biru = magenta');
  ok(D.campurAditif(['#ff0000', '#00ff00', '#0000ff']) === '#ffffff', 'campurAditif 3 primer = putih');
  ok(D.campurAditif(['#ff0000', '#ff0000', '#ff0000']) === '#ff0000', 'campurAditif jenuh tetap merah');
  ok(D.campurAditif([]) === null, 'campurAditif tanpa sumber = null');
  D.terimaSinyalDisplay(THREE, d, false, sumberMerah, 100, { urutan: 1 });
  D.terimaSinyalDisplay(THREE, d, false, sumberBiru, 110, { urutan: 2 });
  D.stepDisplay(THREE, d, false, 5000);
  const hex2 = '#' + d.userData.display.uniforms.uTile.value.getHexString();
  ok(hex2 === '#050505', 'additive: semua OFF -> hitam (dapat ' + hex2 + ')');
}

// ── GHOST PREVIEW (clone/mirror) tidak boleh gosong hitam ──
{
  const asal = D.makeDisplayMaterial(THREE, { warna: '#ff0000' });
  const ghost = D.buatMaterialGhostDisplay(THREE, asal);
  ok(ghost !== asal, 'ghost = material BARU (clone), sumber tidak berubah');
  ok(ghost.transparent === true, 'ghost transparan (anti-gosong)');
  ok(ghost.depthWrite === false, 'ghost tidak menulis depth');
  ok(ghost.opacity > 0 && ghost.opacity < 1, 'ghost ber-opacity (' + ghost.opacity + ')');
  ok(!!ghost.userData.uniformsDisplay, 'ghost tetap membawa uniform grid (grid terlihat)');
  ok(ghost.userData.uniformsDisplay.uOpacity.value === 0.55, 'ghost punya uniform opacity (0.55 default)');
  ok(/uOpacity/.test(ghost.fragmentShader), 'alpha shader memakai uOpacity (bukan selalu 1.0)');
  ok(!/vec4\(mix\(uTile, uSeam, seam\), 1\.0\)/.test(ghost.fragmentShader), 'alpha TIDAK dikunci 1.0');
  const g2 = D.buatMaterialGhostDisplay(THREE, asal, { opacity: 0.07 });
  ok(g2.userData.uniformsDisplay.uOpacity.value === 0.07, 'opacity ghost bisa diatur (0.07)');
  ok(asal.opacity === 1 && !asal.transparent, 'material asli TIDAK ikut berubah');
}

// ── DETEKSI PERUBAHAN: sumber yang DIHAPUS tidak boleh meninggalkan catatan ON ──
{
  const d = buat('d4');
  D.attachDisplayParts(THREE, d, {});
  const merah = { uuid: 'm4', material: new THREE.MeshBasicMaterial(), userData: {} };
  merah.material.userData = { paintColor: '#ff0000' };
  D.terimaSinyalDisplay(THREE, d, true, merah, 0, { urutan: 0 });
  ok(d.userData.display.warna === '#ff0000', 'sumber ON -> merah tersimpan');
  // kabel/sumber DIHAPUS: tidak ada panggilan off, hanya sinkron per frame
  let ada = { m4: true };
  const level = (uuid) => (ada[uuid] ? true : undefined);
  D.sinkronSumberDisplay(THREE, d, level, 10);
  ok(d.userData.display.sumberUrut.size === 1, 'sumber masih ada -> catatan tetap');
  ada = {};                                  // sumber dihapus
  D.sinkronSumberDisplay(THREE, d, level, 20);
  ok(d.userData.display.sumberUrut.size === 0, 'sumber dihapus -> catatan dibersihkan (tidak basi)');
  // mode biasa: warna terakhir tetap permanen (sesuai aturan)
  ok(d.userData.display.warna === '#ff0000', 'mode biasa: warna permanen tetap');
  // mode Additive: setelah sumber hilang WAJIB hitam lagi
  const d2 = buat('d5');
  D.attachDisplayParts(THREE, d2, {});
  D.setDisplayAdditive(THREE, d2, true, 0);
  const biru = { uuid: 'b5', material: new THREE.MeshBasicMaterial(), userData: {} };
  biru.material.userData = { paintColor: '#0000ff' };
  D.terimaSinyalDisplay(THREE, d2, true, biru, 10, { urutan: 0 });
  let ada2 = { b5: true };
  D.sinkronSumberDisplay(THREE, d2, (uuid) => (ada2[uuid] ? true : undefined), 20);
  D.stepDisplay(THREE, d2, false, 5000);
  const hex = '#' + d2.userData.display.uniforms.uTile.value.getHexString();
  ok(hex === '#0000ff', 'additive: selama sumber ada tetap biru (' + hex + ')');
  ada2 = {};
  D.sinkronSumberDisplay(THREE, d2, (uuid) => (ada2[uuid] ? true : undefined), 30);
  D.stepDisplay(THREE, d2, false, 6000);
  const hex2 = '#' + d2.userData.display.uniforms.uTile.value.getHexString();
  ok(hex2 === '#050505', 'additive: sumber DIHAPUS -> hitam lagi (dapat ' + hex2 + ')');
}

// ── MODE BIASA: level berubah TANPA panggilan (kabel dilepas) tidak boleh
//    mengunci Display pada satu warna selamanya (laporan pemilik 2026-12-13).
{
  const d = buat('d6');
  D.attachDisplayParts(THREE, d, {});
  const merah = { uuid: 'm6', material: new THREE.MeshBasicMaterial(), userData: {} };
  merah.material.userData = { paintColor: '#ff0000' };
  const biru = { uuid: 'b6', material: new THREE.MeshBasicMaterial(), userData: {} };
  biru.material.userData = { paintColor: '#0000ff' };
  D.terimaSinyalDisplay(THREE, d, true, merah, 0, { urutan: 0 });
  ok(d.userData.display.warna === '#ff0000', 'merah tersalin');
  // kabel dilepas TANPA panggilan off: sinkron per frame melihat level false
  D.sinkronSumberDisplay(THREE, d, (uuid) => (uuid === 'm6' ? false : undefined), 10);
  // sekarang sinyal biru naik: WAJIB terdeteksi sebagai transisi baru
  D.terimaSinyalDisplay(THREE, d, true, biru, 20, { urutan: 1 });
  ok(d.userData.display.warna === '#0000ff',
     'setelah perubahan tanpa panggilan, sinyal berikutnya TETAP terdeteksi (dapat ' + d.userData.display.warna + ')');
}

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
