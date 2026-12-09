// ══════════════════════════════════════════════════════════════════════════
// nsiButton.js — NSI LEVEL 3 #37 "BUTTON" (MECHANICAL INPUT)
// ══════════════════════════════════════════════════════════════════════════
// DATABASE: 0.6 studs tinggi, 2x2 studs → envelope 1.0 x 0.3 x 1.0 block.
// MEKANIK: tap → ON ~200ms lalu OFF; hold → ON sampai lepas.
//
// DESAIN ronde 7 (brainstorm Claude, chat e1d56ace):
//  - Pakai THREE.CylinderGeometry/CircleGeometry/RingGeometry BAWAAN
//    → winding & seam otomatis benar (tidak ada duri / culling).
//  - Warna via new THREE.Color(hex) → linear (color space fix).
//  - Shell #0B141C→#05090D, bezel #141E27, gap #020406.
//  - Cap: dinding #B00000→#6E0000 TERPISAH dari muka #FF1A1A.
//  - Highlight = RingGeometry busur 100°..190° (bukan wedge triangle-fan).
// ══════════════════════════════════════════════════════════════════════════
export const NSI_BTN_SLUG = 'button';
export const NSI_BTN_NAME = 'Button';
export const NSI_BTN_SIZE = [1.0, 0.3, 1.0];
export const BTN_RED = '#FF1A1A';
export const BTN_GREEN = '#33FF33';
export const BTN_PULSE_MS = 200;
export const BTN_SEG = 48;

const C_SHELL_TOP = '#0B141C';
const C_SHELL_BOT = '#05090D';
const C_BEZEL = '#141E27';
const C_GAP = '#020406';
const C_CAP_TOP = '#FF1A1A';
const C_CAP_HL = '#FF5A4A';
const C_CAP_SIDE_TOP = '#C80000';
const C_CAP_SIDE_BOT = '#8A0000';
const C_CAP_PRESSED = '#33FF33';
// Sisi dinding HIJAU saat pressed (biar pinggir ikut hijau, bukan merah)
const C_CAP_SIDE_TOP_ON = '#1FC71F';
const C_CAP_SIDE_BOT_ON = '#128012';

const L = {};   // lazy linears (diisi sekali per THREE)
function linear(THREE, hex) {
  if (!L[hex]) { const c = new THREE.Color(hex); L[hex] = [c.r, c.g, c.b]; }
  return L[hex];
}
function mix(a, b, t) {
  return [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t];
}

/** Ambil geometri THREE bawaan → array posisi + warna per vertex. */
// partMask: 1 = shell/casing (paintable), 0 = lain (immutable)
function collect(THREE, V, geom, colorFn, part = 0) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const c = colorFn ? colorFn(v) : [1, 1, 1];
    V.verts.push(v.x, v.y, v.z);
    V.colors.push(c[0], c[1], c[2], 1);
    V.masks.push(part);
  }
  if (g !== geom) g.dispose();
  geom.dispose();
}

/** Geometri Button. state = 'off' (merah) | 'on' (hijau, cap turun). */
export function makeButtonGeometry(THREE, state) {
  const pressed = state === 'on';
  const V = { verts: [], colors: [], masks: [] };

  const cShellTop = linear(THREE, C_SHELL_TOP);
  const cShellBot = linear(THREE, C_SHELL_BOT);
  const cBezel = linear(THREE, C_BEZEL);
  const cGap = linear(THREE, C_GAP);
  const cCapTop = linear(THREE, pressed ? C_CAP_PRESSED : C_CAP_TOP);
  const cCapHl = linear(THREE, C_CAP_HL);
  const cSideTop = linear(THREE, pressed ? C_CAP_SIDE_TOP_ON : C_CAP_SIDE_TOP);
  const cSideBot = linear(THREE, pressed ? C_CAP_SIDE_BOT_ON : C_CAP_SIDE_BOT);

  // 1) SHELL — CylinderGeometry bawaan: winding & seam benar.
  const shell = new THREE.CylinderGeometry(0.44, 0.44, 0.175, BTN_SEG);
  shell.translate(0, -0.0825, 0);                      // -0.160 .. 0.005 (total 0.30)
  collect(THREE, V, shell, (v) => mix(cShellBot, cShellTop, (v.y + 0.17) / 0.175), 1);

  // 2) BEZEL — silinder tipis gelap.
  const bezel = new THREE.CylinderGeometry(0.415, 0.415, 0.018, BTN_SEG);
  bezel.translate(0, 0.014, 0);                        // 0.005 .. 0.023
  collect(THREE, V, bezel, () => cBezel);

  // 3) GAP — silinder tipis sangat gelap (lebar 0.025).
  const gap = new THREE.CylinderGeometry(0.335, 0.335, 0.025, BTN_SEG);
  gap.translate(0, 0.0355, 0);                         // 0.023 .. 0.048
  collect(THREE, V, gap, () => cGap);

  // 4) CAP — DINDING + MUKA ATAS terpisah (perbaikan Claude ronde 6).
  // FIX (laporan user 2026-12-08): cap melayang di atas lingkaran hitam.
  // Gap hitam puncak = 0.048. Cap duduk TEPAT di situ (OFF), dan saat
  // ditekan turun 0.012 ke dalam lubang (ON). Tidak ada ruang kosong lagi.
  // OFF: cap duduk di cincin hitam. ON: turun 0.035 ke dalam lubang →
  // perubahan visibly jelas saat diklik (laporan user 2026-12-08).
  // FIX (laporan user 2026-12-09): "mentok sampai jangan sampai kelihatan
  // yang hitam hitamnya itu" → cap tenggelam tapi gap hitam tetap terlihat.
  // OFF: cap menonjol 0.035 di atas bezel. ON: cap tenggelam 0.010 di bawah
  // permukaan bezel (delta 0.045 — cukup terlihat, tapi gap tetap ada).
  const capY0 = pressed ? 0.015 : 0.050;
  const capY1 = pressed ? 0.090 : 0.125;
  const capH = capY1 - capY0;
  // 4a) dinding: CylinderGeometry openEnded → tidak ada tutup yang menimpa muka.
  const wall = new THREE.CylinderGeometry(0.34, 0.34, capH, BTN_SEG, 1, true);
  wall.translate(0, (capY0 + capY1) / 2, 0);
  collect(THREE, V, wall, (v) => mix(cSideBot, cSideTop, (v.y - capY0) / capH));

  // 4b) muka atas: CircleGeometry + GRADASI HALUS (Claude polesan ①)
  //     kiri-atas #FF3A30 → kanan-bawah #E81414 via x - z (BUKAN busur).
  const cCapGradA = linear(THREE, '#FF3A30');
  const cCapGradB = linear(THREE, '#E81414');
  const top = new THREE.CircleGeometry(0.34, BTN_SEG);
  top.rotateX(-Math.PI / 2);
  top.translate(0, capY1, 0);
  collect(THREE, V, top, () => cCapTop);

  // 4c) highlight busur DIHAPUS (perintah user: detail lengkungan putih
  //     di ujung cap tidak diinginkan).

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(V.verts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(V.colors, 4));
  g.setAttribute('partMask', new THREE.Float32BufferAttribute(V.masks, 1));
  g.computeBoundingBox();
  g.computeVertexNormals();
  return g;
}

/** Cat casing (partMask=1) pada SATU geometri — warna user dipertahankan
 *  walau geometri di-swap saat tombol ditekan. */
function paintGeo(THREE, g, hex) {
  if (!g || !hex) return false;
  const part = g.getAttribute('partMask');
  const c = g.getAttribute('color');
  if (!c) return false;
  const col = new THREE.Color(hex);
  let touched = false;
  for (let i = 0; i < c.count; i++) {
    if (part && part.getX(i) !== 1) continue;   // hanya casing abu
    c.setXYZ(i, col.r, col.g, col.b);
    touched = true;
  }
  if (touched) c.needsUpdate = true;
  return touched;
}

export function setButtonState(THREE, block, on) {
  if (!block || !block.userData) return;
  const st = block.userData.btn || (block.userData.btn = { on: false });
  st.on = !!on;
  if (!st._geoOff) st._geoOff = makeButtonGeometry(THREE, 'off');
  if (!st._geoOn) st._geoOn = makeButtonGeometry(THREE, 'on');
  // ⚠️ BUG FIX 2026-12-09: warna cat HILANG saat ditekan karena swap geometri.
  // Terapkan paintColor ke KEDUA geometri setiap kali (idempoten).
  if (st.paintColor) {
    paintGeo(THREE, st._geoOff, st.paintColor);
    paintGeo(THREE, st._geoOn, st.paintColor);
  }
  const want = on ? st._geoOn : st._geoOff;
  if (block.geometry !== want) block.geometry = want;
}

export function attachButtonParts(THREE, block, on) {
  const stale = [];
  block.children.forEach((c) => { if (c.userData && c.userData.isButtonPart) stale.push(c); });
  stale.forEach((c) => { block.remove(c); try { c.geometry.dispose(); } catch (e) {} });
  block.userData.isButton = true;
  block.userData.btn = { on: !!on, _geoOff: null, _geoOn: null };
  setButtonState(THREE, block, !!on);
  return block;
}

export function stepButton(block) { return; }
export function paintButton(THREE, block, hex) {
  if (!block || !hex) return false;
  const st = block.userData.btn || (block.userData.btn = { on: false });
  st.paintColor = hex;                       // simpan → dipakai saat swap geometri
  let touched = false;
  if (st._geoOff) touched = paintGeo(THREE, st._geoOff, hex) || touched;
  if (st._geoOn)  touched = paintGeo(THREE, st._geoOn, hex) || touched;
  touched = paintGeo(THREE, block.geometry, hex) || touched;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  mats.forEach(m => { if (m) { m.userData = m.userData || {}; m.userData.paintColor = hex; } });
  return touched;
}
