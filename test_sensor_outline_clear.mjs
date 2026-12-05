// Regresi BAB 314 — koreksi pemilik atas BAB 312: garis OUTLINE ALAT untuk Sensor
// Block wajib berada DI LUAR Sensor, bukan di dalamnya.
//
// Pemilik (verbatim): "setiap ada tools yang diarahkan ke dia yang punya aturan
// 'outline' nah dia itu malah ada di dalamnya bukan diluarnya".
//
// Rancangan: untuk Sensor, kotak pita (shell) diperbesar keluar sejauh lebar
// pita (unit dunia) sehingga pita menempati [tepi kubus .. tepi kubus + lebar],
// dan fragment pita yang garis pandangnya melintasi kubus Sensor (di depan
// ATAU di belakang Sensor) DIBUANG → pita hanya terlihat di luar Sensor dan
// tidak pernah menutup rangka. Block biasa: `uOutside = 0` (rumus lama persis).
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachSensorParts, setSensorTransparency } from './src/utils/nsiSensor.js';
import {
  attachPaintedFrame, attachToolHoverOutline, attachToolSelectOutline, attachDeleteWireframe,
  FRAME_WORLD_WIDTH, TOOL_SEL_WIDTH, outlineBandWorld, rayCrossesSensorBox, sensorShellPoint,
  syncSensorOutlineMode,
} from './src/utils/deleteWireframe.js';

const TEBAL_RANGKA = 0.04;        // unit DUNIA (bab 308/309), berapa pun skalanya

function makeSensor(scale = [1, 1, 1]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  m.userData = { blockSlug: 'sensor_block', anchored: true, isSensor: true };
  attachSensorParts(THREE, m, false);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.updateMatrixWorld(true);
  return m;
}
function makeBlock() {
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  b.userData = { blockSlug: 'wood_block', isBlock: true };
  b.updateMatrixWorld(true);
  return b;
}

let n = 0;
const pass = (msg) => { n++; console.log('PASS ' + msg); };

// ── 1. Sensor: pita berada DI LUAR kubus; block biasa: perilaku lama ──────────
{
  const s = makeSensor();
  const hov = outlineBandWorld(attachToolHoverOutline(s, '#EFBF04'));
  const sel = outlineBandWorld(attachToolSelectOutline(s, '#EFBF04'));
  const del = outlineBandWorld(attachPaintedFrame(s, '#FF0A0A'));
  for (const [nama, band, lebar] of [['hover', hov, FRAME_WORLD_WIDTH], ['terpilih', sel, TOOL_SEL_WIDTH], ['delete', del, FRAME_WORLD_WIDTH]]) {
    assert.equal(band.outside, lebar, `Sensor ${nama}: kotak pita diperbesar sejauh lebar pita`);
    assert.equal(band.width, lebar, `Sensor ${nama}: lebar pita tetap`);
    // pita menempati [half + (outside - width) .. half + outside] → mulai TEPAT di tepi kubus
    assert.ok(band.outside - band.width >= -1e-12, `Sensor ${nama}: pita tidak masuk ke dalam kubus`);
  }
  pass('Sensor: pita hover/terpilih/delete menempati [tepi kubus .. tepi kubus + lebar]');
  // kotak pita diperbesar DI SHADER → bola pembatas geometri (±0,5) tidak mencakupnya;
  // tanpa ini pita bisa ter-cull saat Sensor tepat di tepi layar ("kadang hilang")
  const h = attachToolHoverOutline(makeSensor(), '#EFBF04').line;
  assert.equal(h.frustumCulled, false, 'shell Sensor: tidak ikut frustum culling');
  const b = makeBlock();
  const bb = outlineBandWorld(attachPaintedFrame(b, '#f59e0b'));
  assert.equal(b.userData.__deleteOutline.line.frustumCulled, true, 'shell block biasa: culling seperti biasa');
  assert.equal(bb.outside, 0, 'block biasa: kotak pita tidak diperbesar');
  assert.equal(bb.width, FRAME_WORLD_WIDTH, 'block biasa: lebar pita tetap');
  pass('block biasa: outside = 0 (pita menempel di tepi seperti sebelumnya)');
}

// ── 2. Berbagai skala Sensor: pita tetap di luar, unit dunia ──────────────────
{
  let cek = 0;
  for (const sc of [[1, 1, 1], [2, 2, 2], [1, 3, 1], [0.5, 0.5, 0.5], [3, 0.3, 3], [0.2, 0.2, 0.2]]) {
    const s = makeSensor(sc);
    const hov = outlineBandWorld(attachToolHoverOutline(s, '#EFBF04'));
    const sel = outlineBandWorld(attachToolSelectOutline(s, '#EFBF04'));
    assert.ok(Math.abs(hov.outside - FRAME_WORLD_WIDTH) < 1e-12, `skala ${sc}: perbesaran hover tidak ikut skala`);
    assert.ok(Math.abs(sel.outside - TOOL_SEL_WIDTH) < 1e-12, `skala ${sc}: perbesaran terpilih tidak ikut skala`);
    cek += 2;
  }
  pass(`6 skala Sensor: pita di luar sejauh lebar pita (${cek} pemeriksaan)`);
}

// ── 3. Skala Sensor berubah SETELAH pita terpasang → tidak ada yang perlu di-refit ──
{
  const s = makeSensor([1, 1, 1]);
  const hov = attachToolHoverOutline(s, '#EFBF04');
  const sebelum = outlineBandWorld(hov);
  s.scale.set(1, 4, 2); s.updateMatrixWorld(true);
  assert.deepEqual(outlineBandWorld(hov), sebelum, 'perbesaran/lebar dunia tidak berubah saat di-scale');
  pass('scale setelah pita terpasang: perbesaran & lebar dunia tetap');
}

// ── 4. Garis pandang yang melintasi kubus Sensor → pita dibuang ───────────────
{
  // acuan: kubus Sensor [-0.5, 0.5]^3 di ruang lokal unit box
  const depan = new THREE.Vector3(6, 6, 4);              // kamera di depan-atas-kanan
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  // pita di DEPAN kubus tetapi proyeksinya menimpa kubus (kasus rusuk depan) → buang
  assert.equal(rayCrossesSensorBox(depan, v(0.63, 0.56, 0)), true, 'pita di depan, menimpa kubus → dibuang');
  assert.equal(rayCrossesSensorBox(depan, v(0.63, 0.63, 0)), true, 'tepat di garis rusuk → dibuang');
  // pita di BELAKANG kubus (terlihat lewat kaca) → buang
  assert.equal(rayCrossesSensorBox(depan, v(-0.63, -0.5, 0)), true, 'pita di belakang kubus → dibuang');
  // pita di luar siluet → digambar
  assert.equal(rayCrossesSensorBox(depan, v(0.63, -0.6, 0)), false, 'pita di luar siluet → digambar');
  assert.equal(rayCrossesSensorBox(depan, v(0.63, -0.63, 0.63)), false, 'rusuk bawah-depan shell → digambar');
  assert.equal(rayCrossesSensorBox(depan, v(0.63, 0.63, -0.63)), false, 'pojok belakang shell → digambar');
  assert.equal(rayCrossesSensorBox(depan, v(0.63, 0.63, 0.63)), true, 'pojok depan-atas shell menimpa kubus → dibuang');
  // kamera tegak lurus sumbu X: seluruh muka shell yang sejajar muka kubus → dibuang
  const samping = v(6, 0, 0);
  assert.equal(rayCrossesSensorBox(samping, v(0.63, 0, 0)), true, 'tegak lurus: tengah pita depan → dibuang');
  assert.equal(rayCrossesSensorBox(samping, v(0.63, 0.56, 0)), false, 'tegak lurus: pita di luar tepi atas → digambar');
  // arah nol (kamera segaris sumbu) tidak boleh NaN
  assert.equal(rayCrossesSensorBox(v(6, 0, 0), v(0.63, 0, 0.6)), false, 'arah dengan komponen nol: hasil tetap valid');
  pass('garis pandang melintasi kubus Sensor → dibuang (10 kasus, kembar rumus shader)');
}

// ── 5. Material: uniform & shader terpasang; Sensor terpisah dari block biasa ──
{
  const s1 = makeSensor(), s2 = makeSensor(), b1 = makeBlock();
  const ms1 = attachToolHoverOutline(s1, '#EFBF04').line.material;
  const ms2 = attachToolHoverOutline(s2, '#EFBF04').line.material;
  const mb1 = attachToolHoverOutline(b1, '#EFBF04').line.material;
  assert.ok(ms1 && ms1.uniforms && ms1.uniforms.uOutside, 'material Sensor punya uniform uOutside');
  assert.equal(ms1, ms2, 'Sensor sewarna berbagi material (cache tetap bekerja)');
  assert.notEqual(ms1, mb1, 'material Sensor TERPISAH dari block biasa');
  assert.equal(mb1.uniforms.uOutside.value, 0, 'block biasa tidak tercemar');
  assert.ok(ms1.vertexShader.includes('uOutside') && ms1.fragmentShader.includes('uOutside'), 'shader memuat uOutside');
  assert.ok(ms1.fragmentShader.includes('discard'), 'fragment shader membuang pita yang menimpa Sensor');
  pass('material: uOutside di vertex+fragment, Sensor terpisah, block biasa 0');
}

// ── 6. Koreksi pemilik ("tidak tepat menyelimuti"): cangkang Sensor = kubus Sensor
//       DIBALUT bola sejauh lebar pita → jarak ke Sensor rata di semua sisi dan
//       pojok membulat. Bukan kubus diperbesar (jaraknya tak rata, pojok lain). ──
{
  const s = makeSensor();
  const hs = attachToolHoverOutline(s, '#EFBF04').line;
  assert.equal(hs.geometry.userData.sensorShell, true, 'shell Sensor memakai geometri cangkang khusus');
  assert.ok(hs.geometry.getAttribute('position').count > 24, 'cangkang Sensor punya banyak vertex (pojok membulat)');
  const hb = attachToolHoverOutline(makeBlock(), '#EFBF04').line;
  assert.equal(hb.geometry.userData.sensorShell, undefined, 'block biasa tetap unit box lama');
  assert.equal(hb.geometry.getAttribute('position').count, 24, 'block biasa: 24 vertex (unit box)');

  // kembar rumus vertex shader: titik cangkang = proyeksi ke kotak Sensor + r·arah bebas
  const P = (x, y, z, r) => sensorShellPoint(new THREE.Vector3(x, y, z), new THREE.Vector3(r, r, r));
  const dekat = (a, b, e, label) => assert.ok(a.distanceTo(b) < e, `${label}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
  dekat(P(0.63, 0.1, -0.2, 0.13), new THREE.Vector3(0.63, 0.1, -0.2), 1e-9, 'tengah muka: tetap di 0,63');
  dekat(P(0.63, 0.63, 0.63, 0.13), new THREE.Vector3(0.5, 0.5, 0.5).add(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(0.13)), 1e-9, 'pojok: bola radius 0,13 dari pojok Sensor');
  const tepi = P(0.63, 0.6, 0.2, 0.13);
  dekat(tepi, new THREE.Vector3(0.5, 0.5, 0.2).add(new THREE.Vector3(0.13, 0.1, 0).normalize().multiplyScalar(0.13)), 1e-9, 'tepi: silinder radius 0,13 dari tepi Sensor');
  // lebar pita terpilih (0,045) memakai cangkang yang sama → jarak ke Sensor = 0,045
  dekat(P(0.63, 0.63, 0.63, 0.045), new THREE.Vector3(0.5, 0.5, 0.5).add(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(0.045)), 1e-9, 'pojok: radius mengikuti lebar pita');
  // Sensor di-scale 2×: radius LOKAL dibagi skala → jarak di dunia tetap
  dekat(sensorShellPoint(new THREE.Vector3(0.63, 0.63, 0.63), new THREE.Vector3(0.065, 0.065, 0.065)),
        new THREE.Vector3(0.5, 0.5, 0.5).add(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(0.065)), 1e-9, 'skala 2×: radius lokal 0,065');
  // garis pandang yang hanya MENYINGGUNG Sensor (bukan menembus) tidak dibuang
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  assert.equal(rayCrossesSensorBox(v(6, 0, 0), v(0.63, 0.5, 0)), false, 'menyinggung tepi muka → tidak dianggap menembus');
  assert.equal(rayCrossesSensorBox(v(6, 0, 0), v(0.63, 0.4, 0)), true, 'menembus muka → dibuang');
  pass('cangkang Sensor membalut Sensor dengan jarak = lebar pita (7 kasus) + singgung ≠ tembus');
}

// ── 7. Koreksi pemilik: Sensor INVISIBLE (100%) tidak punya rangka yang perlu
//       dilindungi → outline-nya WAJIB sama persis dengan block biasa (pita di
//       tepi kubus → tampak seperti kubus), bukan cangkang luar berlubang. ───────
{
  const s = makeSensor();
  attachToolHoverOutline(s, '#EFBF04');
  attachToolSelectOutline(s, '#EFBF04');
  assert.equal(syncSensorOutlineMode(s), false, 'mode pertama kali hanya dicatat');
  assert.equal(syncSensorOutlineMode(s), false, 'tanpa perubahan → no-op');
  assert.equal(setSensorTransparency(s, 100), true, 'Sensor jadi invisible');
  assert.equal(syncSensorOutlineMode(s), true, 'Sensor invisible → outline terpasang ulang');
  assert.equal(syncSensorOutlineMode(s), false, 'sesudahnya no-op');
  const H = s.userData.__propHoverOutline.line, S = s.userData.__toolSelOutline.line;
  assert.equal(H.geometry.userData.sensorShell, undefined, 'hover Sensor invisible: unit box');
  assert.equal(H.geometry.getAttribute('position').count, 24, 'hover Sensor invisible: 24 vertex');
  assert.equal(H.material.uniforms.uOutside.value, 0, 'hover Sensor invisible: tanpa cangkang');
  assert.equal(H.material.uniforms.uFrameWorld.value, FRAME_WORLD_WIDTH, 'lebar hover tetap');
  assert.equal(S.geometry.userData.sensorShell, undefined, 'terpilih Sensor invisible: unit box');
  assert.equal(S.material.uniforms.uOutside.value, 0, 'terpilih Sensor invisible: tanpa cangkang');
  assert.equal(S.material.uniforms.uFrameWorld.value, TOOL_SEL_WIDTH, 'lebar terpilih tetap');
  assert.equal('#' + S.material.uniforms.uColor.value.getHexString(), '#efbf04', 'warna tetap');
  assert.equal(s.children.filter(c => c.material && c.material.uniforms && c.material.uniforms.uFrameWorld).length, 2, 'tidak ada shell ganda');

  // Sensor yang SUDAH invisible lalu di-hover/klik → langsung seperti block biasa
  const s2 = makeSensor();
  setSensorTransparency(s2, 100);
  const h2 = attachToolHoverOutline(s2, '#12B34A').line;
  assert.equal(h2.geometry.userData.sensorShell, undefined, 'hover pada Sensor invisible: unit box');
  assert.equal(h2.material.uniforms.uOutside.value, 0, 'hover pada Sensor invisible: tanpa cangkang');

  // kembali terlihat (0%) saat masih terpilih → cangkang dipasang lagi
  setSensorTransparency(s, 0);
  assert.equal(syncSensorOutlineMode(s), true, 'dipasang ulang saat Sensor terlihat lagi');
  assert.equal(s.userData.__propHoverOutline.line.geometry.userData.sensorShell, true, 'hover kembali cangkang');
  assert.equal(s.userData.__toolSelOutline.line.geometry.userData.sensorShell, true, 'terpilih kembali cangkang');

  // warna delete (HDR 4×) tidak boleh rusak oleh pasang ulang
  const s3 = makeSensor();
  attachDeleteWireframe(s3);
  const warnaAsli = s3.userData.__deleteOutline.line.material.uniforms.uColor.value;
  setSensorTransparency(s3, 100);
  syncSensorOutlineMode(s3);
  assert.ok(s3.userData.__deleteOutline.line.material.uniforms.uColor.value.equals(warnaAsli), 'warna HDR delete tetap');

  assert.equal(syncSensorOutlineMode(makeBlock()), false, 'block biasa: no-op');
  pass('Sensor invisible: outline = pita tepi kubus seperti block biasa; kembali cangkang saat terlihat');
}

console.log(`${n} PASS, 0 FAIL`);
