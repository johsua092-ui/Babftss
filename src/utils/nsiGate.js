// ══════════════════════════════════════════════════════════════════════════
// nsiGate.js — NSI LEVEL 3 #48 "GATE" (gerbang logika; nama identitas "Gate")
// ══════════════════════════════════════════════════════════════════════════
// DATABASE PEMILIK (bab 248, nomor urut 48):
//   "Gate : tingginya 0.75 studs, panjang kanan kirinya 1 studs, lebar depan
//    belakang 1 studs" → envelope block = [0.5, 0.375, 0.5] (1 block = 2 studs).
//
// DESAIN (14 foto referensi 2026-12-12 + konsultasi Claude ronde 1-2, skor
// rencana 7/10 → 8/10):
//   chip IC: cap atas MELEBAR, bodi bawah lebih kecil & gelap, 6 kaki pipih,
//   muka atas bergrain; simbol logika di muka atas.
//
// ATURAN PEMILIK (mengikat):
//   1. Mode = { op: 'AND'|'OR'|'XOR', not: boolean } — BUKAN 4 boolean, supaya
//      keadaan ilegal (NOT saja) MUSTAHIL secara struktur.
//   2. Panel Property menampilkan 4 tombol: AND, OR, XOR, NOT (urutan ini).
//      AND/OR/XOR saling eksklusif = PINDAH mode. NOT = toggle tambahan.
//   3. Minimal 1 dari AND/OR/XOR selalu aktif; NOT sendirian ILEGAL.
//   4. Warna indikator = NILAI LOGIKA output: hijau terang = 1, hitam-abu = 0.
//   5. Gate tanpa kabel masuk = sumber listrik SAH bila NOT aktif (perintah
//      pemilik 2026-12-13: "NOT ... sumber listrik gratis itu mutlak dan sah").
//
// POLA TEKNIS (mengikuti nsiSwitch.js yang sudah ACC):
//   - Mesh utama = material bersama (VertexColor unlit, bisa dicat).
//   - Bagian dinamis (muka simbol + indikator) = ANAK MESH, dibangun ulang
//     oleh attachGateParts() saat mode/status berubah → clone/mirror/undo
//     memakai fungsi yang sama.
//   - Winding dipaksa lewat _qN/_tN (normal eksplisit per muka).
// ══════════════════════════════════════════════════════════════════════════

export const NSI_GT_SLUG = 'gate';
export const NSI_GT_NAME = 'Gate';
export const NSI_GT_LABEL = 'Gate';

// ── ukuran (studs → block): 1 × 0.75 × 1 studs ──
export const NSI_GT_SIZE = [0.5, 0.375, 0.5];

// ── proporsi chip (dari foto, dikalibrasi Claude ronde 1) ──
const GT_CAP_X = 0.25;    // setengah lebar cap atas (1.00 studs penuh)
const GT_CAP_Z = 0.25;    // setengah dalam cap atas (1.00 studs penuh)
// tinggi cap DIKURANGI 0.01 dari 0.10: simbol diangkat 0.01 di atas muka cap
// (SYM_LIFT) supaya anti z-fighting, jadi puncak simbol tetap = bbox 0.375.
// (Saran Claude ronde 2 butir 1: "kurangi tinggi cap 0.01 supaya bbox tetap".)
// ⚠️ PROPORSI SAMPING TERUKUR (laporan pemilik 2026-12-13 "dari samping kurang
// sesuai referensi" + Claude r13 menyarankan cap/badan/kaki ≈ 32/48/20):
// kaki 0.05 (13%) · badan 0.18 (48%) · cap 0.135 (36%).
// ⚠️ ARITMETIKA BBOX: puncak simbol = muka cap + 0.01 (SYM_LIFT), jadi
// kaki+badan+cap harus 0.365 (bukan 0.375): 0.05 + 0.18 + 0.135 = 0.365.
const GT_CAP_H = 0.135;  // tinggi cap (0.27 studs; ruang 0.01 untuk simbol)
const GT_BODY_X = 0.20;   // setengah lebar bodi bawah (0.80 studs)
const GT_BODY_Z = 0.17;   // setengah dalam bodi bawah (0.68 studs)
const GT_BODY_H = 0.18;   // tinggi bodi bawah (0.36 studs)
// ⚠️ Claude r13: kaki referensi = PELAT TEGAK yang menempel di sisi badan
// (bukan pad kecil di dasar). Pelat dari dasar bbox sampai dasar badan; di atas
// dasar badan sisi itu sudah ditutup badan, jadi pelat tak terlihat menumpuk.
const GT_LEG_H = 0.05;    // tinggi pelat kaki (0.10 studs, dari dasar bbox)
// JEBAKAN TERUKUR (bab 324, saran Claude ronde 3 diverifikasi angka): lebar 0.20
// dengan pusat 0.15 membuat kaki BERTUMPUK (rentang [-0.25,-0.05] [-0.10,0.10]
// [0.05,0.25]) → terbaca SATU pelat abu, bukan 3. Target: lebar 0.10, celah 0.05
// → pusat -0.15 / 0 / +0.15, rentang [-0.20,-0.10] [-0.05,0.05] [0.10,0.20].
const GT_LEG_X = 0.05;    // setengah lebar kaki (0.10 block)
// ⚠️ JEBAKAN TERUKUR (Claude r4-r7): penampang kaki hampir kubus (0.10 x 0.08)
// → terbaca "kaki meja", bukan pin IC. Referensi = PELAT PIPIH: lebar tetap
// 0.10 di sepanjang x, tebal ke arah sumbu simbol (z) dibuat TIPIS 0.04.
const GT_LEG_Z = 0.02;    // setengah tebal kaki (0.04 block, tipis ala pin IC)
const GT_LEG_POS_X = 0.15;          // pusat kaki: −0.15, 0, +0.15 (celah 0.05 NYATA)
// ⚠️ Claude r14: pelat 0.05 masih terbaca pad kecil. Referensi = strip abu yang
// BERTUMPANG dengan badan lalu menjulur sedikit di bawah. Ujung atas pelat =
// 45% tinggi badan di atas dasar badan; total tinggi kaki 0.131 (saran 0.12-0.14).
const GT_LEG_OVER_BODY = 0.45;      // fraksi tinggi badan yang ditumpangi pelat kaki

// posisi vertikal: kaki dari dasar bbox, bodi, cap
const GT_Y0 = -NSI_GT_SIZE[1] / 2;  // dasar bbox = −0.1875
const GT_LEG_Y0 = GT_Y0;
const GT_LEG_Y1 = GT_Y0 + GT_LEG_H;
const GT_BODY_Y0 = GT_LEG_Y1;
const GT_BODY_Y1 = GT_BODY_Y0 + GT_BODY_H;
const GT_CAP_Y0 = GT_BODY_Y1;
const GT_CAP_Y1 = GT_CAP_Y0 + GT_CAP_H;   // puncak = +0.1875 (tepat bbox)

// ── palet (foto: cap biru bergrain, bodi navy gelap, kaki abu terang) ──
const GT_CAP = '#2b5a84';
const GT_BODY = '#0d1f33';
const GT_LEG = '#b5b5b8';
const GT_SYM = '#000000';          // simbol hitam murni
const GT_ON = '#00E000';           // hijau terang (indikator ON)
const GT_OFF = '#2A3440';          // hitam-abu (indikator OFF)

// ── primitif winding (pola bab 239/246: normal eksplisit per muka) ────────
function _qN(faces, cols, scales, pts, n, hex, shade) {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
  faces.push(dot >= 0 ? pts : [pts[0], pts[3], pts[2], pts[1]]);
  cols.push(hex);
  scales.push(shade == null ? 1.0 : shade);
}

function _box(faces, cols, scales, x0, x1, y0, y1, z0, z1, hex, shTop) {
  if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
  if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
  if (x0 > x1) { const t = x0; x0 = x1; x1 = t; }
  const P = (x, y, z) => [x, y, z];
  _qN(faces, cols, scales, [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], [0,0,1], hex, shTop * 0.92);
  _qN(faces, cols, scales, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y1,z0), P(x0,y1,z0)], [0,0,-1], hex, shTop * 0.78);
  _qN(faces, cols, scales, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], [0,-1,0], hex, shTop * 0.55);
  _qN(faces, cols, scales, [P(x0,y1,z0), P(x1,y1,z0), P(x1,y1,z1), P(x0,y1,z1)], [0,1,0], hex, shTop);
  _qN(faces, cols, scales, [P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], [-1,0,0], hex, shTop * 0.72);
  _qN(faces, cols, scales, [P(x1,y0,z0), P(x1,y0,z1), P(x1,y1,z1), P(x1,y1,z0)], [1,0,0], hex, shTop * 0.86);
}

function _build(THREE, faces, cols, scales, parts) {
  const pos = [];
  for (const f of faces) {
    if (f.length === 4) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
    else pos.push(...f[0], ...f[1], ...f[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const col = new Float32Array(pos.length);
  // partMask (pola Button bab 322): 1 = casing/cap (PAINTABLE), 0 = lain.
  const mask = parts ? new Float32Array(pos.length / 3) : null;
  let vi = 0;
  for (let fi = 0; fi < faces.length; fi++) {
    const c = new THREE.Color(cols[fi]);
    const sc = scales[fi] != null ? scales[fi] : 1.0;
    const pm = parts ? parts[fi] : 0;
    const vCnt = faces[fi].length === 4 ? 6 : 3;
    for (let k = 0; k < vCnt; k++) {
      col[vi * 3] = Math.min(1, c.r * sc);
      col[vi * 3 + 1] = Math.min(1, c.g * sc);
      col[vi * 3 + 2] = Math.min(1, c.b * sc);
      if (mask) mask[vi] = pm;
      vi++;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (mask) geo.setAttribute('partMask', new THREE.BufferAttribute(mask, 1));
  geo.computeVertexNormals();
  return geo;
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 1 — BADAN STATIS: cap (tanpa muka atas), bodi bawah, 6 kaki
// ══════════════════════════════════════════════════════════════════════════
function _housingFaces(faces, cols, scales, parts) {
  parts = parts || [];   // call site lama (tanpa mask) tetap jalan
  // cap atas: kotak TANPA muka atas (muka atas = anak mesh simbol/indikator)
  // ⚠️ ATURAN PEMILIK 2026-12-13: "kalau di cat harusnya yang pinggir kotaknya
  // itu yang berubah warna, yang biru muda ituloh ... sisanya tidak berubah".
  // Maka HANYA muka cap (5 muka samping) yang paint-able (part 1); bodi,
  // kaki, simbol, dan indikator = part 0 (immutable).
  const P = (x, y, z) => [x, y, z];
  const cx = GT_CAP_X, cz = GT_CAP_Z, y0 = GT_CAP_Y0, y1 = GT_CAP_Y1;
  const CAP = 1;
  _qN(faces, cols, scales, [P(-cx,y0,cz), P(cx,y0,cz), P(cx,y1,cz), P(-cx,y1,cz)], [0,0,1], GT_CAP, 0.92); parts.push(CAP);
  _qN(faces, cols, scales, [P(-cx,y0,-cz), P(cx,y0,-cz), P(cx,y1,-cz), P(-cx,y1,-cz)], [0,0,-1], GT_CAP, 0.78); parts.push(CAP);
  _qN(faces, cols, scales, [P(-cx,y0,-cz), P(cx,y0,-cz), P(cx,y0,cz), P(-cx,y0,cz)], [0,-1,0], GT_CAP, 0.55); parts.push(CAP);
  _qN(faces, cols, scales, [P(-cx,y0,-cz), P(-cx,y0,cz), P(-cx,y1,cz), P(-cx,y1,-cz)], [-1,0,0], GT_CAP, 0.72); parts.push(CAP);
  _qN(faces, cols, scales, [P(cx,y0,-cz), P(cx,y0,cz), P(cx,y1,cz), P(cx,y1,-cz)], [1,0,0], GT_CAP, 0.86); parts.push(CAP);

  // bodi bawah (kotak penuh) + 6 kaki: TIDAK paint-able
  const nBodi = faces.length;
  _box(faces, cols, scales, -GT_BODY_X, GT_BODY_X, GT_BODY_Y0, GT_BODY_Y1, -GT_BODY_Z, GT_BODY_Z, GT_BODY, 0.90);

  // 6 kaki = PELAT TEGAK menempel di sisi bodi (Claude r13): tepi dalam pelat
  // = permukaan bodi (GT_BODY_Z), pelat naik sampai bawah cap, dan menjulur ke
  // bawah melewati dasar badan. Tiga pelat per sisi dengan celah nyata.
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 0, 1]) {
      const cx0 = sx * GT_LEG_POS_X;
      const zIn = sz * GT_BODY_Z;                 // menempel tepat di bodi
      const zOut = sz * (GT_BODY_Z + 2 * GT_LEG_Z);
      _box(faces, cols, scales,
        cx0 - GT_LEG_X, cx0 + GT_LEG_X,
        GT_Y0, GT_BODY_Y0 + GT_LEG_OVER_BODY * GT_BODY_H,   // menjulur ke atas menyisir badan
        Math.min(zIn, zOut), Math.max(zIn, zOut),
        GT_LEG, 0.95);
    }
  }
  while (parts.length < faces.length) parts.push(0);
  return parts;
}

// ── CACHE GEOMETRI (bab 324, keluhan pemilik "lag saat XOR/XNOR berkedip") ──
// ⚠️ TERUKUR: housing 0.78 ms + muka atas simbol ~2.0 ms DIBANGUN ULANG tiap
// kali indikator berubah. Geometri ini hanya bergantung pada (op, not, on),
// jadi cukup dibangun SEKALI lalu dipakai bersama. Blok TIDAK memutasi
// geometrinya (attach hanya mengganti referensi), jadi aman dipakai bersama.
const _cacheHousing = new Map();     // THREE -> geometry housing
const _cacheTop = new Map();         // THREE|op|not|on -> geometry muka atas
export function clearGateGeometryCache() {
  for (const g of _cacheHousing.values()) { try { g.dispose(); } catch (e) {} }
  for (const g of _cacheTop.values()) { try { g.dispose(); } catch (e) {} }
  _cacheHousing.clear(); _cacheTop.clear();
}

/** Badan statis Gate (cap + bodi + kaki) sebagai BufferGeometry (cached). */
export function makeGateHousingGeometry(THREE, fresh) {
  if (!fresh && _cacheHousing.has(THREE)) return _cacheHousing.get(THREE);
  const faces = [], cols = [], scales = [], parts = [];
  _housingFaces(faces, cols, scales, parts);
  const geo = _build(THREE, faces, cols, scales, parts);
  _cacheHousing.set(THREE, geo);
  return geo;
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 2 — MUKA ATAS DINAMIS: indikator + simbol logika
// ══════════════════════════════════════════════════════════════════════════
// Simbol digambar sebagai pita garis rata (segitiga) 0.01 block di atas muka.
const SYM_LIFT = 0.01;
const SYM_Y = GT_CAP_Y1 + SYM_LIFT;
const SYM_T = 0.020;   // setengah tebal pita simbol (dinaikkan dari 0.012: garis 0.024 blok di muka 0.5 too thin -> antialiasing terbaca 'putus')

/** Pita garis lurus (persegi panjang) di bidang XZ pada ketinggian y. */
function _strip(faces, cols, scales, x0, z0, x1, z1, hex, halfT) {
  const ht = halfT == null ? SYM_T : halfT;
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len * ht, nz = dx / len * ht;   // tegak lurus arah garis
  _qN(faces, cols, scales,
    [[x0 - nx, SYM_Y, z0 - nz], [x1 - nx, SYM_Y, z1 - nz],
     [x1 + nx, SYM_Y, z1 + nz], [x0 + nx, SYM_Y, z0 + nz]],
    [0, 1, 0], hex, 1.0);
}

/** Busur garis (untuk OR/XOR/NOT) di bidang XZ. */
function _arc(faces, cols, scales, cx, cz, r, a0, a1, seg, hex, halfT) {
  const ht = halfT == null ? SYM_T : halfT;
  for (let i = 0; i < seg; i++) {
    const t0 = a0 + (a1 - a0) * (i / seg);
    const t1 = a0 + (a1 - a0) * ((i + 1) / seg);
    const p0 = [cx + r * Math.cos(t0), cz + r * Math.sin(t0)];
    const p1 = [cx + r * Math.cos(t1), cz + r * Math.sin(t1)];
    const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
    const ox = mx - cx, oz = mz - cz;
    const ol = Math.hypot(ox, oz) || 1;
    const nx = ox / ol * ht, nz = oz / ol * ht;
    _qN(faces, cols, scales,
      [[p0[0] - nx, SYM_Y, p0[1] - nz], [p1[0] - nx, SYM_Y, p1[1] - nz],
       [p1[0] + nx, SYM_Y, p1[1] + nz], [p0[0] + nx, SYM_Y, p0[1] + nz]],
      [0, 1, 0], hex, 1.0);
  }
}

/** Lingkaran NOT (cincin) di ujung output simbol. */
function _bubble(faces, cols, scales, cx, cz, r, hex) {
  _arc(faces, cols, scales, cx, cz, r, 0, Math.PI * 2, 16, hex, SYM_T);
}

// ── STROKE MENERUS dengan MITER JOIN (saran Claude ronde 3) ────────────
// Satu jalur polyline digambar sebagai RIBBON MENERUS: vertex bersama di
// setiap titik sambung (miter = perpotongan dua offset), BUKAN quad lepas
// per segmen (quad lepas = celah segitiga + gerigi di sambungan).
function _stroke(faces, cols, scales, pts, hex, halfT, closed) {
  const ht = halfT == null ? SYM_T : halfT;
  const n = pts.length;
  if (n < 2) return;
  // offset normal per titik sambung (miter: rata-rata normal ternormalisasi)
  const off = [];
  for (let i = 0; i < n; i++) {
    let ox = 0, oz = 0;
    // CLOSED: indeks melingkar → setiap titik (termasuk sambungan) punya 2 segmen
    // → miter penuh = sudut benar-benar menutup (Claude r6/r7).
    const segs = [];
    if (closed) {
      segs.push((i - 1 + n) % n, i % n);
    } else {
      if (i > 0) segs.push(i - 1);
      if (i < n - 1) segs.push(i);
    }
    for (const k of segs) {
      const k2 = (k + 1) % n;
      const dx = pts[k2][0] - pts[k][0], dz = pts[k2][1] - pts[k][1];
      const l = Math.hypot(dx, dz) || 1;
      ox += -dz / l; oz += dx / l;
    }
    const l = Math.hypot(ox, oz) || 1;
    // ⚠️ CAP DATAR DI UJUNG TERBUKA (Claude r7): miter di ujung polyline
    // terbuka membuat "kait segitiga". Di ujung, pakai normal SEGMEN TERAKHIR
    // saja (bukan rata-rata) → ujung persegi rapi.
    if (!closed && segs.length === 1) {
      const k = segs[0], k2 = closed ? (k + 1) % n : k + 1;
      const dx = pts[k2][0] - pts[k][0], dz = pts[k2][1] - pts[k][1];
      const l = Math.hypot(dx, dz) || 1;
      off.push([(-dz / l) * ht, (dx / l) * ht]);
      continue;
    }
    // ⚠️ Claude r15 "tip OR bertakik": di ujung polyline TERBUKA yang titiknya
    // punya DUA segmen, miter penuh membuat sudut runcing menonjol keluar
    // melewati ujung tetangga → takik. Ujung terbuka WAJIB rata (butt): pakai
    // normal segmen satunya saja, sama seperti kasus satu-segmen di atas.
    if (!closed && (i === 0 || i === n - 1)) {
      const k = i === 0 ? segs[0] : segs[segs.length - 1];
      const k2 = i === 0 ? k + 1 : k;
      const dx = pts[k2][0] - pts[k][0], dz = pts[k2][1] - pts[k][1];
      const l = Math.hypot(dx, dz) || 1;
      off.push([(-dz / l) * ht, (dx / l) * ht]);
      continue;
    }
    // ⚠️ JEBAKAN TERUKUR (Claude r5-r11 + probe): miter penuh di tikungan
    // kurva (θ mendekati 180° pada polyline halus) membuat l = |Σ normal| ≈ 0
    // → ht/l MELEDAK. Batas miter 2.5x TIDAK menolong bila l sangat kecil
    // karena 1/0.05 = 20 > 2.5 tapi tetap menghasilkan lonjakan dari sisi lain.
    // FIX: batas bawah l (anti-degenerate) + rasio miter 1.25.
    // ⚠️ BUG TERUKUR: di segmen LURUS l = 2 (dua normal sama). Miter yang
    // benar = ht/cos(θ/2) = 2·ht/l (= ht untuk lurus). Saya dulu menulis ht/l
    // -> kontur kurva SETENGAH tebal dari lead (persis keluhan Claude r3).
    const lSafe = Math.max(l, 0.35);
    let len = ht;
    if (segs.length === 2) len = Math.min((2 * ht) / lSafe, ht * 1.10);   // r12: tip OR halus
    off.push([(ox / l) * len, (oz / l) * len]);
  }
  const nSeg = closed ? n : n - 1;
  for (let i = 0; i < nSeg; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const oa = off[i], ob = off[(i + 1) % n];
    _qN(faces, cols, scales,
      [[a[0] - oa[0], SYM_Y, a[1] - oa[1]], [b[0] - ob[0], SYM_Y, b[1] - ob[1]],
       [b[0] + ob[0], SYM_Y, b[1] + ob[1]], [a[0] + oa[0], SYM_Y, a[1] + oa[1]]],
      [0, 1, 0], hex, 1.0);
  }
}

/** Busur sebagai polyline (untuk _stroke). */
function _arcPts(cx, cz, r, a0, a1, seg) {
  const out = [];
  for (let i = 0; i <= seg; i++) {
    const t = a0 + (a1 - a0) * (i / seg);
    out.push([cx + r * Math.cos(t), cz + r * Math.sin(t)]);
  }
  return out;
}

/**
 * ANULUS (cincin) sebagai quad band — BUKAN stroker.
 * ⚠️ JEBAKAN TERUKUR (Claude ronde 4): memakai _stroke pada loop kecil dengan
 * miter → offset dalam runtuh → duri radial (gerigi), lubang hilang.
 * Anulus dibangun langsung: titik luar (R) & dalam (r) pada sudut yang sama.
 */
function _annulus(faces, cols, scales, cx, cz, R, r, seg, hex) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const o0 = [cx + R * Math.cos(a0), cz + R * Math.sin(a0)];
    const o1 = [cx + R * Math.cos(a1), cz + R * Math.sin(a1)];
    const i0 = [cx + r * Math.cos(a0), cz + r * Math.sin(a0)];
    const i1 = [cx + r * Math.cos(a1), cz + r * Math.sin(a1)];
    _qN(faces, cols, scales,
      [[i0[0], SYM_Y, i0[1]], [o0[0], SYM_Y, o0[1]], [o1[0], SYM_Y, o1[1]], [i1[0], SYM_Y, i1[1]]],
      [0, 1, 0], hex, 1.0);
  }
}

/**
 * Simbol logika untuk mode tertentu. Semua di XZ (muka atas), dilihat dari +Y:
 * X = kiri-kanan, Z = depan-belakang.
 * ORIENTASI MENGIKAT DARI 14 FOTO (Claude ronde 3, diverifikasi): OUTPUT di
 * sisi KIRI (−X, ujung runcing/garis lead) dan 2 INPUT di sisi KANAN (+X).
 * `op` = 'AND' | 'OR' | 'XOR', `not` = boolean (cincin di dekat output).
 */
function _symbolFaces(faces, cols, scales, op, not) {
  const hex = GT_SYM;
  // ⚠️ BATAS: seluruh simbol WAJIB di dalam cap (±0.25) dengan margin ≥0.03.
  // Terukur sebelumnya: lead input 0.40 (+miter) melebihi cap → bbox jebol
  // 0.82 block. Skala sekarang: 0.70 terhadap koordinat awal.
  const K = 0.46;
  const X = (v) => v * K, Z = (v) => v * K;
  const IN = X(0.40);                    // ujung lead input
  // ⚠️ ARITMETIKA TERUKUR (laporan pemilik + Claude r13): dulu OUT = X(-0.42)
  // = -0.1932, sedangkan tepi kiri cincin NOT = -0.1886 → garis keluaran hanya
  // 0.0046 panjang (terbaca TIDAK ADA). Ujung keluaran sekarang absolut -0.22
  // (margin 0.03 dari tepi cap 0.25) dan dipakai SEMUA mode.
  const OUT = -0.22;
  const v = Z(0.09);                      // jarak garis input dari tengah
  const ht = SYM_T * K;                  // tebal garis ikut mengecil
  // lead output (dari badan ke ujung kiri)
  // ⚠️ SATU pintu untuk lead output (Claude r11): dulu jalur OR/XOR memanggil
  // outLead tanpa memeriksa `not` -> lead dari badan + lead dari cincin = garis
  // menembus lubang. Guard di SATU fungsi ini mencegah bug muncul lagi.
  const outLead = (xBody) => { if (!not) _stroke(faces, cols, scales, [[xBody, 0], [OUT, 0]], hex, ht); };
  // 2 lead input (dari punggung kanan ke ujung kanan)
  const inLeads = (xBack) => {
    _stroke(faces, cols, scales, [[xBack, v], [IN, v]], hex, ht);
    _stroke(faces, cols, scales, [[xBack, -v], [IN, -v]], hex, ht);
  };
  if (op === 'AND') {
    // ⚠️ JEBAKAN TERUKUR berulang (Claude r4-r7, DIBUKTIKAN tes piksel 2D):
    // busur & garis datar sebagai DUA stroke terpisah ber-cap datar → sudut
    // tidak menutup (goresan ganda, garis datar terlihat putus, sisi kiri
    // terpisah). Perpanjang garis = hanya memindahkan gejala (tonjolan).
    // BENAR: SATU polyline berurutan tertutup, miter di SEMUA sudut.
    const xBack = X(0.14), xArc = X(-0.02), r = Z(0.19);
    const arcHalf = _arcPts(xArc, 0, r, Math.PI / 2, Math.PI * 1.5, 24);  // atas -> bawah
    const path = [[xBack, r], ...arcHalf, [xBack, -r]];
    _stroke(faces, cols, scales, path, hex, ht, true);   // TERTUTUP: miter di sambungan
    outLead(Math.min(xArc - r, xArc));
    inLeads(xBack);
  } else {
    const tip = [X(-0.20), 0], backTop = [X(0.12), Z(0.19)];
    const curveTop = [];
    const c1 = [X(-0.02), Z(0.19)], c2 = [X(-0.14), Z(0.09)];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, mt = 1 - t;
      curveTop.push([
        mt*mt*mt*backTop[0] + 3*mt*mt*t*c1[0] + 3*mt*t*t*c2[0] + t*t*t*tip[0],
        mt*mt*mt*backTop[1] + 3*mt*mt*t*c1[1] + 3*mt*t*t*c2[1] + t*t*t*tip[1],
      ]);
    }
    const back = [];
    const cq = [X(0.04), 0];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, mt = 1 - t;
      back.push([
        mt*mt*backTop[0] + 2*mt*t*cq[0] + t*t*backTop[0],
        mt*mt*backTop[1] + 2*mt*t*cq[1] + t*t*(-backTop[1]),
      ]);
    }
    // ⚠️ LARANGAN: JANGAN gabungkan tiga komponen OR menjadi satu polyline
    // tertutup. Terukur: tumpang tindih naik 984 -> 2.205 piksel (kurva halus
    // yang menutup kembali bertumpuk di tip). Komponen TERPISAH = paling sedikit
    // tumpukan. Tumpang tindih sisa (13-15%) = normal stroke kurva, warna sama
    // (hitam) sehingga tidak terlihat.
    // ⚠️ Claude r16 "sisa potongan diagonal di tip": atas & bawah dulu DUA
    // stroke terpisah -> masing-masing ber-cap rata tegak lurus segmennya dan
    // potongan keduanya tidak berimpit di sudut runcing. BENAR: SATU polyline
    // terbuka atas -> tip -> bawah dengan satu join di tip (miter dibatasi
    // ht*1.10 oleh _stroke, jadi tidak meledak). Ini BUKAN pelanggaran
    // larangan sebelumnya: larangan itu untuk polyline TERTUTUP.
    const curveBottom = curveTop.slice().reverse().map(([x, z]) => [x, -z]);
    _stroke(faces, cols, scales, [...curveTop, ...curveBottom.slice(1)], hex, ht);
    _stroke(faces, cols, scales, back, hex, ht);
    outLead(tip[0]);
    // lead input mulai TEPAT di kurva punggung pada ketinggian v
    const backXAt = (zv) => {
      for (let i = 0; i < back.length - 1; i++) {
        const [x0, z0] = back[i], [x1, z1] = back[i + 1];
        if ((z0 - zv) * (z1 - zv) <= 0 && Math.abs(z1 - z0) > 1e-9) {
          const tt = (zv - z0) / (z1 - z0);
          return x0 + (x1 - x0) * tt;
        }
      }
      return back[Math.floor(back.length / 2)][0];
    };
    // ⚠️ JEBAKAN TERUKUR (Claude r7/r8 + probe): lead input XOR WAJIB mulai dari
    // busur KEDUA (paling luar), BUKAN dari punggung OR. Ronde 7 saya MENAMBAH
    // lead baru dari busur luar tanpa menghapus lead lama → tetap "pagar".
    // BENAR: satu kalil lead, dari titik awal yang ditentukan.
    const dx = Z(0.11);
    if (op === 'XOR') {
      // busur kedua = SALINAN punggung OR penuh digeser ke arah input.
      // ⚠️ BUG ARITMETIKA TERUKUR: titik busur OR berada di sekitar pusat
      // (0,0) dengan |z| hingga 0.19K; menggeser SELURUH busur ke arah +x
      // membuat lengkungnya TERBALIK (cembung vs cekung) sehingga memotong
      // lead & punggung. BENAR: geser ke arah input (SISI PUNGGUNG +x) sambil
      // mempertahankan kelengkungan -> cermin terhadap sumbu z lalu geser.
      const arc2 = back.map(([x, z]) => [x + dx, z]);
      _stroke(faces, cols, scales, arc2, hex, ht);
    }
    const xLead = op === 'XOR' ? backXAt(v) + dx : backXAt(v);
    _stroke(faces, cols, scales, [[xLead, v], [IN, v]], hex, ht);
    _stroke(faces, cols, scales, [[xLead, -v], [IN, -v]], hex, ht);
  }
  if (not) {
    // ⚠️ CINCIN NOT (Claude r5/r6/r8): lubang ~0.58 rasio, pusat menyinggung
    // LUAR badan, tebal anulus = tebal stroke (R − rIn = ht, r8), lead berhenti
    // di titik cincin.
    // ⚠️ R diperkecil Z(0.095) -> Z(0.07): cincin besar mendorong garis keluaran
    // keluar bbox. Sekarang tepi kiri cincin = -0.1656, garis keluaran sampai
    // -0.22 → panjang 0.0544 (~3x tebal garis penuh), jelas terlihat.
    const R = Z(0.07), rIn = R - 2 * ht;    // tebal anulus = 2*ht (sama dgn garis)
    const xEnd = op === 'AND' ? X(-0.21) : X(-0.20);   // ujung badan (garis tengah)
    // ⚠️ Claude r15: cincin hanya bersinggungan SATU titik dengan badan ->
    // di ukuran kecil terbaca terpisah. Majukan ht supaya menumpang badan.
    const cx = xEnd - R + ht * 0.6;
    _annulus(faces, cols, scales, cx, 0, R, rIn, 32, hex);
    // lead output: GARIS KELUARAN yang JELAS setelah cincin (perintah pemilik
    // 2026-12-13). Mulai TEPAT di tepi luar cincin, bukan di dalamnya.
    _stroke(faces, cols, scales, [[cx - R, 0], [OUT, 0]], hex, ht);
  }
}

/**
 * Muka atas: pelat indikator (hijau terang = ON / hitam-abu = OFF) + simbol.
 * Satu mesh; material = clone block.material dengan color dikunci putih agar
 * cat tidak mengubah status (pola tuas Switch).
 *
 * GRAIN (saran Claude ronde 3): muka atas dipecah ke grid kecil dengan noise
 * vertex color ±3% (deterministik, bukan acak tiap panggilan) supaya tekstur
 * bergrain referensi terbaca di material unlit. Pelat menutup SELURUH muka cap
 * (tanpa inset) → tidak ada garis tepi gelap antara pelat dan sisi cap.
 */
const GRAIN_GRID = 16;
function _grain(f) {
  // hash deterministik dari koordinat sel → ±0.03
  const h = Math.sin(f[0] * 12.9898 + f[1] * 78.233) * 43758.5453;
  return 1.0 + (h - Math.floor(h) - 0.5) * 0.06;
}

export function makeGateTopGeometry(THREE, op, not, on) {
  const key = THREE;
  const kk = op + '|' + (not ? 1 : 0) + '|' + (on ? 1 : 0);
  let per = _cacheTop.get(key);
  if (!per) { per = new Map(); _cacheTop.set(key, per); }
  if (per.has(kk)) return per.get(kk);
  const faces = [], cols = [], scales = [];
  const plate = on ? GT_ON : GT_OFF;
  const ix = GT_CAP_X, iz = GT_CAP_Z;     // menutup penuh muka cap
  const y = GT_CAP_Y1 + 0.001;
  // pelat dipecah grid kecil + noise grain (satu bidang dengan cap)
  const step = (2 * ix) / GRAIN_GRID;
  for (let gi = 0; gi < GRAIN_GRID; gi++) {
    for (let gj = 0; gj < GRAIN_GRID; gj++) {
      const x0 = -ix + gi * step, x1 = x0 + step;
      const z0 = -iz + gj * step, z1 = z0 + step;
      _qN(faces, cols, scales,
        [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]],
        [0, 1, 0], plate, _grain([gi, gj]));
    }
  }
  _symbolFaces(faces, cols, scales, op, not);
  const geo = _build(THREE, faces, cols, scales);
  per.set(kk, geo);
  return geo;
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 3 — GABUNGAN (untuk ikon / pratinjau / makeNsiGeometry)
// ══════════════════════════════════════════════════════════════════════════

/** Geometri gabungan Gate untuk mode tertentu (dipakai ikon & pratinjau). */
export function makeGateGeometry(THREE, mode, on) {
  const m = normalizeGateMode(mode);
  const faces = [], cols = [], scales = [];
  _housingFaces(faces, cols, scales);
  // pelat atas + simbol digabung ke geometri yang sama (ikon/pratinjau)
  const topFaces = [], topCols = [], topScales = [];
  const plate = on ? GT_ON : GT_OFF;
  const ix = GT_CAP_X - 0.005, iz = GT_CAP_Z - 0.005;
  const y = GT_CAP_Y1 + 0.001;
  _qN(topFaces, topCols, topScales,
    [[-ix, y, iz], [ix, y, iz], [ix, y, -iz], [-ix, y, -iz]], [0, 1, 0], plate, 1.0);
  _symbolFaces(topFaces, topCols, topScales, m.op, m.not);
  faces.push(...topFaces); cols.push(...topCols); scales.push(...topScales);
  return _build(THREE, faces, cols, scales);
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 4 — MODE & LOGIKA (satu sumber kebenaran)
// ══════════════════════════════════════════════════════════════════════════
export const GATE_OPS = ['AND', 'OR', 'XOR'];

/**
 * Normalisasi mode. Aturan pemilik: AND/OR/XOR minimal satu; NOT hanya
 * gabungan. Input ilegal dikoreksi ke mode sah terdekat (tidak pernah
 * menghasilkan { op: null }).
 */
export function normalizeGateMode(mode) {
  const m = mode && typeof mode === 'object' ? mode : {};
  let op = typeof m.op === 'string' ? m.op.toUpperCase() : 'AND';
  if (!GATE_OPS.includes(op)) op = 'AND';
  return { op, not: !!m.not };
}

/**
 * Evaluasi logika. Input tak tersambung = false (kecuali NOT: input 0 → 1,
 * sesuai perintah pemilik "NOT = sumber listrik sah").
 *
 * ⚠️ ATURAN PEMILIK 2026-12-13 (input tunggal = BUFFER):
 *   - 0 atau 1 sambungan input → Gate BERTINDAK SEBAGAI BUFFER: keluaran =
 *     nilai input itu (A gabungan), APA PUN op-nya (AND/OR/XOR).
 *   - ≥ 2 sambungan → wajib mematuhi aturan gerbangnya (AND/OR/XOR).
 * Kenapa AND beda? AND(1, 0) = 0 karena port B kosong dianggap 0 → AND dengan
 * satu input SELALU 0, padahal pemilik ingin 1 masuk 1 keluar. OR dan XOR
 * kebetulan sudah buffer dengan satu input (A||0 = A, A!==0 = A).
 * `n` = jumlah sambungan. Tanpa `n` (pemanggil lama/test) = aturan gerbang.
 */
export function evalGate(op, not, a, b, n) {
  const A = !!a, B = !!b;
  let out;
  if (typeof n === 'number' && n <= 1) out = A;         // BUFFER
  else if (op === 'OR') out = A || B;
  else if (op === 'XOR') out = A !== B;
  else out = A && B;
  return not ? !out : out;
}

/** Cat HANYA casing cap (partMask = 1). Bodi, kaki, simbol, indikator tetap. */
export function paintGate(THREE, block, hex) {
  if (!block || !hex) return false;
  const col = new THREE.Color(hex);
  block.userData = block.userData || {};
  block.userData.gatePaintColor = hex;
  let touched = false;
  let target = block.geometry;
  // ⚠️ Geometri DI-CACHE & DIPAKAI BERSAMA: mencat langsung akan mewarnai SEMUA
  // Gate. Salin dulu (geometri kecil, hanya sekali per aksi cat) lalu pasang.
  if (target && target.clone) {
    const salinan = target.clone();
    block.geometry = salinan;
    target = salinan;
  }
  if (target && target.getAttribute) {
    const part = target.getAttribute('partMask');
    const c = target.getAttribute('color');
    if (c) {
      for (let i = 0; i < c.count; i++) {
        if (part && part.getX(i) !== 1) continue;      // hanya cap biru
        c.setXYZ(i, col.r, col.g, col.b);
        touched = true;
      }
      if (touched) c.needsUpdate = true;
    }
  }
  return touched;
}

/**
 * Aturan klik tombol panel (perintah pemilik):
 *   - klik AND/OR/XOR = PINDAH mode (bukan menambah),
 *   - klik NOT = toggle tambahan,
 *   - AND/OR/XOR tidak bisa dinonaktifkan (minimal satu selalu aktif).
 * Mengembalikan mode baru.
 */
export function clickGateMode(mode, which) {
  const m = normalizeGateMode(mode);
  if (which === 'NOT') return { op: m.op, not: !m.not };
  const op = String(which || '').toUpperCase();
  if (!GATE_OPS.includes(op)) return m;
  return { op, not: m.not };
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 5 — RUNTIME: ATTACH ANAK MESH (pola attachSwitchParts yang ACC)
// ══════════════════════════════════════════════════════════════════════════

function _buangAnak(block, flag) {
  const buang = [];
  block.children.forEach((c) => { if (c.userData && c.userData[flag]) buang.push(c); });
  buang.forEach((c) => {
    block.remove(c);
    try { c.geometry.dispose(); } catch (e) {}
  });
}

/**
 * Pasang/bangun ulang muka atas Gate (indikator + simbol). Aman dipanggil
 * berulang: place, clone, mirror, restore/undo, ghost, ganti mode.
 * `mode` = { op, not }, `on` = hasil evaluasi logika (hijau bila true).
 */
export function attachGateParts(THREE, block, mode, on) {
  if (!block || !block.userData) return null;
  const m = normalizeGateMode(mode);
  _buangAnak(block, 'isGateTop');
  // ⚠️ BUG SERIUS TERUKUR (laporan pemilik 2026-12-13): geometri UTAMA dari
  // makeNsiGeometry SUDAH memuat pelat+simbol di y 0.1785/0.1875, lalu anak
  // simbol dipasang DI BIDANG YANG SAMA -> dua simbol bertumpuk persis
  // (z-fighting "tumpuk menumpuk"). Pola Switch yang sudah ACC:
  // attach MENGGANTI block.geometry dengan housing (badan saja).
  const lama = block.geometry;
  const hg = makeGateHousingGeometry(THREE);
  block.geometry = hg;
  // ⚠️ JANGAN dispose geometri lama: geometri sekarang DI-CACHE & DIPAKAI
  // BERSAMA antar blok (bab 324). Dispose = merusak blok lain.
  const cat = block.userData.gatePaintColor;
  if (cat) { try { paintGate(THREE, block, cat); } catch (e) {} }
  const geo = makeGateTopGeometry(THREE, m.op, m.not, !!on);
  let mat = block.material;
  if (block.material && block.material.clone) {
    mat = block.material.clone();
    if (mat.color && mat.color.set) mat.color.set('#ffffff'); // status kunci
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
  }
  const top = new THREE.Mesh(geo, mat);
  top.userData.isGateTop = true;
  top.userData.__gateShown = !!on;   // status yang SEDANG tampil (untuk reconcile)
  top.userData.statePart = true;      // paint harus melewati bagian status
  top.position.set(0, 0, 0);
  block.add(top);
  block.userData.isGate = true;
  block.userData.gate = m;
  block.userData.gateOn = !!on;
  return top;
}

/** Anak muka atas (null kalau belum ada). */
export function getGateTop(block) {
  if (!block) return null;
  for (let i = 0; i < block.children.length; i++) {
    const c = block.children[i];
    if (c.userData && c.userData.isGateTop) return c;
  }
  return null;
}

/** Bangun ulang muka atas dari state blok (dipakai loop per frame / undo). */
export function refreshGate(THREE, block, on) {
  const g = block && block.userData && block.userData.gate;
  if (!g) return null;
  return attachGateParts(THREE, block, g, on === undefined ? block.userData.gateOn : on);
}

export const GT_BUILD_ID = 'gate-fase1-model';
