// ══════════════════════════════════════════════════════════════════════════
// nsiLightBulb.js — NSI LEVEL 3 #41 "LIGHT BULB" (FASE 1 = MODEL)
// ══════════════════════════════════════════════════════════════════════════
// SUMBER DIMENSI: "Database anggota NSI level 3.md" nomor urut 41 —
//   tinggi 0.9 studs · panjang kanan-kiri 0.6 studs · lebar depan-belakang
//   0.6 studs  →  envelope block X 0.30 × Y 0.45 × Z 0.30  (1 block = 2 studs).
//
// SUMBER BENTUK: 2 foto pemilik (folder kerja, hash f3bdb416… & 992ea7c4…),
// diukur piksel + BRAINSTORM CLAUDE (SOP bab 219/226, chat bdc04a68…).
// Claude ronde 1 (skor 3/10) mengoreksi:
//   • Bola = kaca FROSTED (hampir opak), BUKAN bening: alpha 0.88–0.92,
//     gradasi vertex atas #b8bcc0 → bawah #8a8e94, 14 segmen (low-poly).
//   • Base = DUA pita TANPA celah & TANPA cap terang: atas #1b3a56,
//     bawah #0b1620, matte.
//   • Neck = frustum abu #b9bcc0, 8–10 sisi, radius atas 0.16 studs,
//     bawah 0.18 studs (0.08 → 0.09 block), ujung atas masuk ke bola.
//   • Proporsi: base ⌀ = bola ⌀ = 0.6 studs; base y −0.225..−0.15;
//     neck −0.15..−0.075; bola pusat +0.075 r 0.15 (2/3 tinggi total).
//   • Fringe CYAN #6fd8e8 di siluet (shell 1.04×, alpha ~0.22).
//
// Semua angka bbox tetap: 0.300 × 0.450 × 0.300, pusat (0,0,0) — bab 249.
// ══════════════════════════════════════════════════════════════════════════

export const NSI_LB_SLUG = 'light_bulb';
export const NSI_LB_NAME = 'Light Bulb';
export const NSI_LB_SIZE = [0.30, 0.45, 0.30]; // 0.6 × 0.9 × 0.6 studs (DB #41)

const LB_GLASS_TOP = 0xd4d8dc;  // kaca frosted TERANG (Claude r2: lighting menggelapkan)
const LB_GLASS_BOTTOM = 0xb4b8bc; // bawah lebih gelap (gradasi)
const LB_GLASS_ALPHA = 0.90;    // HAMPIR OPAK (Claude r1: jangan bening)
const LB_NECK_HEX = 0xc4c6ca;   // frustum abu terang (Claude r2)
const LB_BASE_TOP = 0x162f47;   // navy (Claude r3: digelapkan sedikit)
const LB_BASE_BOTTOM = 0x0e1b29; // navy sangat gelap, BUKAN hitam (Claude r3)
const LB_RIM_CYAN = 0xa8ecf4;   // cyan PUCAT terang (Claude r7)
const LB_RIM_ALPHA = 0.45;      // r7
const LB_CYAN_TINT = 0xc8eef2;  // tint cyan lembut di sepertiga bawah bola

/**
 * Gabungkan BufferGeometry (position/normal/uv/color + index), mandiri tanpa
 * BufferGeometryUtils (THREE=parameter, pola blockShapes.js).
 */
function mergeParts(geos) {
  let vCount = 0, iCount = 0;
  for (const g of geos) {
    vCount += g.attributes.position.count;
    iCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv  = new Float32Array(vCount * 2);
  const col = new Float32Array(vCount * 4);
  const idx = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal,
          t = g.attributes.uv, c = g.attributes.color;
    pos.set(p.array, vo * 3);
    nor.set(n.array, vo * 3);
    if (t) uv.set(t.array, vo * 2);
    col.set(c.array, vo * 4);
    const gi = g.index;
    if (gi) {
      for (let k = 0; k < gi.count; k++) idx[io + k] = gi.array[k] + vo;
      io += gi.count;
    } else {
      for (let k = 0; k < p.count; k++) idx[io + k] = vo + k;
      io += p.count;
    }
    vo += p.count;
  }
  const G = geos[0].constructor;
  const A = geos[0].attributes.position.constructor;
  const I = geos[0].index.constructor;
  const out = new G();
  out.setAttribute('position', new A(pos, 3));
  out.setAttribute('normal', new A(nor, 3));
  out.setAttribute('uv', new A(uv, 2));
  out.setAttribute('color', new A(col, 4));
  out.setIndex(new I(idx, 1));
  return out;
}

/** Warna seragam (linear space — bab 238). */
function paint(THREE, geo, hex, alpha) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    arr[i * 4 + 0] = c.r; arr[i * 4 + 1] = c.g; arr[i * 4 + 2] = c.b; arr[i * 4 + 3] = alpha;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 4));
  return geo;
}

/**
 * Bake SHADING bola ke vertex color (Claude r5) — karena material unlit,
 * volume harus dibakar sendiri:
 *   n = normal vertex, L = normalize(-0.32, 0.45, 0.83)
 *   dasar = lerp(#78787e → #a8a8ae, clamp(dot(n,L)*0.5+0.5, 0, 1))
 *   highlight: putih jika dot > 0.985, falloff #dcdce0 sampai 0.95
 */
function paintShadedSphere(THREE, geo, hexDark, hexLight, alpha, silhouetteGlow) {
  const cd = new THREE.Color(hexDark), cl = new THREE.Color(hexLight);
  const ch = new THREE.Color(0xdcdce0);
  const cg = new THREE.Color(0x9fe0e8); // pendar siluet (r7)
  const L = new THREE.Vector3(-0.32, 0.45, 0.83).normalize();
  const nrm = geo.attributes.normal, pos = geo.attributes.position;
  const arr = new Float32Array(pos.count * 4);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).normalize();
    const d = n.dot(L);
    const t = Math.min(1, Math.max(0, d * 0.5 + 0.5));
    let r = cd.r + (cl.r - cd.r) * t;
    let g = cd.g + (cl.g - cd.g) * t;
    let b = cd.b + (cl.b - cd.b) * t;
    // pendar cyan ke dalam pada cincin siluet (|n.z| < 0.4) — dibake
    if (silhouetteGlow && Math.abs(n.z) < 0.4) {
      const kg = 0.45 * (1 - Math.abs(n.z) / 0.4);
      r += (cg.r - r) * kg; g += (cg.g - g) * kg; b += (cg.b - b) * kg;
    }
    if (d > 0.985) {
      const k = Math.min(1, (d - 0.985) / 0.010);  // 0.985..0.995 (r6: perkecil)
      const tr = ch.r + (1 - ch.r) * k;
      const tg = ch.g + (1 - ch.g) * k;
      const tb = ch.b + (1 - ch.b) * k;
      r += (tr - r) * k; g += (tg - g) * k; b += (tb - b) * k;
    }
    arr[i * 4 + 0] = r; arr[i * 4 + 1] = g; arr[i * 4 + 2] = b; arr[i * 4 + 3] = alpha;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 4));
  return geo;
}

/**
 * Geometri Light Bulb — satu mesh. bbox TEPAT 0.30 × 0.45 × 0.30, pusat (0,0,0).
 * Urutan gambar: fringe cyan → base → neck → BOLA terakhir (frosted menimpa).
 */
export function makeLightBulbGeometry(THREE) {
  const parts = [];        // grup GLASS (material 0, transparan)
  const partsOpaque = []; // grup DUDUKAN (material 1, OPAQUE — permintaan pemilik)

  // 0) FRINGE CYAN — DUA shell konsentris (Claude r8): pendar view-independent.
  //    Keduanya winding DIBALIK, normal tetap keluar (inverted hull).
  const shells = [
    { r: 0.1635, a: 0.75 },   // 1.09x — shell luar
    { r: 0.1598, a: 0.55 },   // 1.065x — shell tengah (transisi 3 tingkat, r9)
    { r: 0.1560, a: 0.35 },   // 1.04x — shell dalam
  ];
  for (const sh of shells) {
    const rim = new THREE.SphereGeometry(sh.r, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.88);
    rim.translate(0, 0.075, 0);
    paint(THREE, rim, 0xb8f2f8, sh.a);
    const ia = rim.index.array;
    for (let k = 0; k < ia.length; k += 3) { const tmp = ia[k + 1]; ia[k + 1] = ia[k + 2]; ia[k + 2] = tmp; }
    rim.index.needsUpdate = true;
    parts.push(rim);
  }

  // 1) BASE — DUA pita tanpa celah, tanpa cap terang (Claude r1)
  const baseTop = new THREE.CylinderGeometry(0.150, 0.150, 0.040, 32, 1);
  baseTop.translate(0, -0.170, 0);     // −0.190 .. −0.150
  partsOpaque.push(paint(THREE, baseTop, LB_BASE_TOP, 1.0));
  const baseBottom = new THREE.CylinderGeometry(0.150, 0.150, 0.035, 32, 1);
  baseBottom.translate(0, -0.2075, 0); // −0.225 .. −0.190
  partsOpaque.push(paint(THREE, baseBottom, LB_BASE_BOTTOM, 1.0));

  // 2) NECK — frustum 10 sisi (low-poly), ujung atas MASUK ke bola
  const neck = new THREE.CylinderGeometry(0.095, 0.105, 0.110, 10, 1, true); // r9: ujung masuk bola (tutup celah)
  neck.translate(0, -0.1025, 0);       // −0.1575 .. −0.0475 (0.0275 masuk bola)
  parts.push(paintShadedSphere(THREE, neck, 0x86878c, 0xaeb0b4, 1.0)); // r6: neck ikut di-bake

  // 3) BOLA — frosted, low-poly, gradasi vertikal (Claude r1)
  const bulb = new THREE.SphereGeometry(0.150, 28, 20); // r5: 20-24 utk highlight tajam
  bulb.translate(0, 0.075, 0);
  parts.push(paintShadedSphere(THREE, bulb, 0x78787e, 0xa8a8ae, LB_GLASS_ALPHA, false));

  const geoGlass = mergeParts(parts);
  const geoBase = mergeParts(partsOpaque);
  const geo = mergeParts([geoGlass, geoBase]);
  // GROUPS: 0 = glass (transparan), 1 = dudukan (OPAQUE, transparency 0)
  const nGlass = geoGlass.index.count;
  const nBase = geoBase.index.count;
  geo.clearGroups();
  geo.addGroup(0, nGlass, 0);
  geo.addGroup(nGlass, nBase, 1);

  // ── Jaminan bbox TEPAT + pusat origin (bab 249) ──────────────────────────
  geo.computeBoundingBox();
  const size = new THREE.Vector3(); geo.boundingBox.getSize(size);
  const center = new THREE.Vector3(); geo.boundingBox.getCenter(center);
  geo.translate(-center.x, -center.y, -center.z);
  const target = NSI_LB_SIZE;
  const sx = target[0] / size.x, sy = target[1] / size.y, sz = target[2] / size.z;
  if (Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4 || Math.abs(sz - 1) > 1e-4) geo.scale(sx, sy, sz);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}
