// ══════════════════════════════════════════════════════════════════════════
// nsiBigSwitch.js — NSI LEVEL 3 #43 "BIG SWITCH" (bab 287, redesain bab 288)
// ══════════════════════════════════════════════════════════════════════════
// DIMENSI DATABASE: tinggi 1.25 · kiri-kanan 1.7 · depan-belakang 3 studs →
// satuan blok (1 blok = 2 studs): X 0.85 · Y 0.625 · Z 1.50.
//
// REDESAIN BAB 288 — konsultasi Claude (akun baru, 2026-12-01), dieksekusi
// 100% dari spek "DIAGNOSIS DAN SPEK REDESAIN: BIG SWITCH". Perbaikan akar:
//   1. Rel/dek TERBALIK → sekarang alur hitam DATAR + 4 bos lingkaran.
//   2. Stopper dihapus.
//   3. Tuas diperbesar: total 0.80, bola radius 0.10, shaft radius 0.085.
//   4. Kaki = prisma trapesium (bukan tiang kotak).
//   5. Panel indikator 0.24 × 0.80 memanjang di tengah; strip depan DIHAPUS.
//   6. Plakat pindah ke KEDUA sisi miring ±X (bukan muka depan).
//   7. Pelat alas dihapus; bodi langsung frustum dari y=0.
//   8. Warna bodi teal-abu (bukan biru-abu); tuas lavender-abu.
//   9. Arah tuas: MATI z=−0.42, NYALA z=+0.42 (foto 2/3).
//
// Koordinat kerja: y=0 di DASAR bodi (sesuai spek). Seluruh geometri digeser
// −0.3125 di akhir supaya bbox terpusat di origin block (aturan app).
// Jumlah triangle: bodi 12 + alur 4 + bos 64 + panel 10 + plakat 24 +
// kaki 24 + shaft 32 + bola 448 = 618 (< 3000).
// ══════════════════════════════════════════════════════════════════════════

export const NSI_BS_SLUG = 'big_switch';
export const NSI_BS_NAME = 'Big Switch';
export const NSI_BS_SIZE = [0.85, 0.625, 1.5];

// MERAH = MATI, HIJAU = memberi daya (warna murni sesuai referensi).
export const BS_RED = '#FF0000';
export const BS_GREEN = '#00FF00';

// ── palet body (spek A) ──
const C_TOP = '#5B6E6E';
const C_XP = '#4D6061';
const C_XN = '#3E4F51';
const C_ZP = '#475A5B';
const C_ZN = '#3A4B4D';
const C_BOT = '#2A3536';
const C_TRACK = '#0A0A0A';
const C_PLAQUE = '#7E9494';
const C_PLAQUE_TOP = '#8CA3A3';
const C_FOOT_SIDE = '#2C2C3A';
const C_FOOT_FB = '#3A3A4C';
const C_FOOT_TOP = '#4A4A5E';
const C_SHAFT_TOP = '#C8CCE0';
const C_SHAFT_SIDE = '#B4B8CE';
const C_SHAFT_BOT = '#8E92A8';

// ── geometri (spek A–I) ──
const BY = 0.32;                 // tinggi bodi; permukaan atas
const BX0 = 0.425, BZ0 = 0.750;  // alas bodi (memenuhi envelope X/Z)
const BX1 = 0.350, BZ1 = 0.600;  // atas bodi
const TRACK_X = 0.23, TRACK_HW = 0.025, TRACK_Z = 0.45;
const BOSS_R = 0.07;
const PANEL_HX = 0.12, PANEL_HZ = 0.40, PANEL_H = 0.012;
const PLQ_Y0 = 0.085, PLQ_Y1 = 0.135, PLQ_HZ = 0.45, PLQ_OUT = 0.02;
const FOOT_X = 0.23, FOOT_HX = 0.023;   // R3: tebal X 0.046
const FOOT_Z0 = 0.09, FOOT_Z1 = 0.05;
const FOOT_YB = 0.30;   // R3: dasar kaki turun 0.02 ke dalam alur
// BAB 302 (spek Claude, banding referensi): diameter shaft 0,23 W (= 0,1955,
// r 0,0978) dan ujung berbentuk KAPSUL (r ujung ≈ 1,05 × r shaft), bukan bola
// besar. SHAFT_Y diturunkan 0,005 supaya puncak ujung tetap ≤ 0,625 (bbox).
const SHAFT_R = 0.098, SHAFT_HL = 0.30, SHAFT_Y = 0.520;
const BALL_R = 0.103, BALL_X = 0.30;

// Posisi tuas sepanjang Z: MATI = belakang (−0.42), NYALA = depan (+0.42).
export const BS_OFF_Z = -0.42;
export const BS_ON_Z = 0.42;
export const BS_ANIM_MS = 420;

// Geser vertikal: spek memakai y=0 di dasar; app butuh bbox terpusat.
// Bbox y: 0 .. 0.625 (puncak bola = 0.525 + 0.10). Pusat = 0.3125.
const Y_OFF = -0.3125;

// Referensi THREE untuk repaint warna di dalam animasi (tanpa parameter).
let _THREE_REF = null;

export const BS_BBOX = [0.85, 0.625, 1.50];

// ══════════════════════════════════════════════════════════════════════════
// PRIMITIF — winding dipaksa menghadap normal
// ══════════════════════════════════════════════════════════════════════════

function _qN(faces, cols, scales, masks, pts, n, hex, shade, mask) {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
  faces.push(dot >= 0 ? pts : [pts[0], pts[3], pts[2], pts[1]]);
  cols.push(hex);
  scales.push(shade == null ? 1.0 : shade);
  // BAB 301: mask = KODE BAGIAN (0 = tak bercat, 1 = batang tuas, 2 = kaki).
  masks.push(typeof mask === 'number' ? mask : (mask ? 1 : 0));
}

/** Quad per-vertex dengan winding DIPAKSA keluar dari `center`. */
function _qOut(faces, cols, scales, masks, pts, vhex, center) {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const mx = (pts[0][0] + pts[1][0] + pts[2][0] + pts[3][0]) / 4 - center[0];
  const my = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4 - center[1];
  const mz = (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4 - center[2];
  const dot = n[0] * mx + n[1] * my + n[2] * mz;
  if (dot >= 0) {
    faces.push(pts); cols.push(vhex.slice(0, 4));
  } else {
    faces.push([pts[0], pts[3], pts[2], pts[1]]);
    cols.push([vhex[0], vhex[3], vhex[2], vhex[1]]);
  }
  scales.push(1.0); masks.push(0);
}

/** Segitiga per-vertex dengan winding DIPAKSA keluar dari `center`. */
function _tOut(faces, cols, scales, masks, p0, p1, p2, vhex, center) {
  const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const cx = (p0[0] + p1[0] + p2[0]) / 3 - center[0];
  const cy = (p0[1] + p1[1] + p2[1]) / 3 - center[1];
  const cz = (p0[2] + p1[2] + p2[2]) / 3 - center[2];
  const dot = n[0] * cx + n[1] * cy + n[2] * cz;
  if (dot >= 0) {
    faces.push([p0, p1, p2]); cols.push(vhex.slice(0, 3));
  } else {
    faces.push([p0, p2, p1]); cols.push([vhex[0], vhex[2], vhex[1]]);
  }
  scales.push(1.0); masks.push(0);
}

/** Segitiga dengan warna PER-VERTEX (bola kutub). */
function _tV(faces, cols, scales, masks, p0, p1, p2, vhex) {
  faces.push([p0, p1, p2]);
  cols.push(vhex.slice(0, 3));
  scales.push(1.0);
  masks.push(0);
}

/** Quad dengan warna PER-VERTEX (dipakai dinding alur bergradasi). */
function _qV(faces, cols, scales, masks, pts, n, vhex, shade, mask) {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
  if (dot >= 0) {
    faces.push(pts); cols.push(vhex.slice(0, 4));
  } else {
    faces.push([pts[0], pts[3], pts[2], pts[1]]);
    cols.push([vhex[0], vhex[3], vhex[2], vhex[1]]);
  }
  scales.push(shade == null ? 1.0 : shade);
  masks.push(typeof mask === 'number' ? mask : (mask ? 1 : 0));
}

function _tN(faces, cols, scales, masks, p0, p1, p2, n, hex, shade, mask) {
  const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
  faces.push(dot >= 0 ? [p0, p1, p2] : [p0, p2, p1]);
  cols.push(hex);
  scales.push(shade == null ? 1.0 : shade);
  masks.push(typeof mask === 'number' ? mask : (mask ? 1 : 0));
}

function _box(faces, cols, scales, masks, x0, x1, y0, y1, z0, z1, hex, shTop, mask) {
  if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
  const P = (x, y, z) => [x, y, z];
  _qN(faces, cols, scales, masks, [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], [0,0,1], hex, shTop * 0.92, mask);
  _qN(faces, cols, scales, masks, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y1,z0), P(x0,y1,z0)], [0,0,-1], hex, shTop * 0.78, mask);
  _qN(faces, cols, scales, masks, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], [0,-1,0], hex, shTop * 0.55, mask);
  _qN(faces, cols, scales, masks, [P(x0,y1,z0), P(x1,y1,z0), P(x1,y1,z1), P(x0,y1,z1)], [0,1,0], hex, shTop, mask);
  _qN(faces, cols, scales, masks, [P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], [-1,0,0], hex, shTop * 0.72, mask);
  _qN(faces, cols, scales, masks, [P(x1,y0,z0), P(x1,y0,z1), P(x1,y1,z1), P(x1,y1,z0)], [1,0,0], hex, shTop * 0.86, mask);
}

function _paint(THREE, g, faces, cols, scales, masks) {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const bar = new Float32Array(pos.count);
  const leg = new Float32Array(pos.count);
  const part = new Float32Array(pos.count);
  const shade = new Float32Array(pos.count);
  const K4 = [0, 1, 2, 0, 2, 3];
  const K3 = [0, 1, 2];
  let vi = 0;
  for (let f = 0; f < faces.length; f++) {
    const isArr = Array.isArray(cols[f]);
    const cU = isArr ? null : new THREE.Color(cols[f]);
    const sc = scales[f] != null ? scales[f] : 1.0;
    const isQuad = faces[f].length === 4;
    const vCnt = isQuad ? 6 : 3;
    const km = isQuad ? K4 : K3;
    const code = masks[f] || 0;   // 0 = immutable, 1 = BODI, 2 = shaft, 3 = kaki
    for (let k = 0; k < vCnt; k++) {
      const c = isArr ? new THREE.Color(cols[f][km[k]]) : cU;
      col[vi * 3] = Math.min(1, c.r * sc);
      col[vi * 3 + 1] = Math.min(1, c.g * sc);
      col[vi * 3 + 2] = Math.min(1, c.b * sc);
      bar[vi] = code === 1 ? 1 : 0;
      leg[vi] = code === 3 ? 1 : 0;
      part[vi] = code;
      shade[vi] = sc;
      vi++;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('barMask', new THREE.BufferAttribute(bar, 1));
  g.setAttribute('legMask', new THREE.BufferAttribute(leg, 1));
  g.setAttribute('partMask', new THREE.BufferAttribute(part, 1));
  g.setAttribute('shadeFactor', new THREE.BufferAttribute(shade, 1));
  return g;
}

function _build(THREE, faces, cols, scales, masks) {
  const pos = [];
  for (const f of faces) {
    if (f.length === 4) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
    else pos.push(...f[0], ...f[1], ...f[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  _paint(THREE, geo, faces, cols, scales, masks);
  return geo;
}

/** Geser semua titik face ke offset global (Y_OFF / z tuas). */
function _shiftFaces(faces, from, dy, dz) {
  for (let f = from; f < faces.length; f++) {
    for (const p of faces[f]) { p[1] += dy; p[2] += dz; }
  }
}

// ══════════════════════════════════════════════════════════════════════════
// A. BODI — frustum 12 triangle (+ bottom)
// ══════════════════════════════════════════════════════════════════════════

function _bodyFaces(THREE, faces, cols, scales, masks) {
  const P = (x, y, z) => [x, y, z];
  _topFaces(THREE, faces, cols, scales, masks);
  _qN(faces, cols, scales, masks,
    [P(-BX0, 0, -BZ0), P(BX0, 0, -BZ0), P(BX0, 0, BZ0), P(-BX0, 0, BZ0)],
    [0, -1, 0], C_BOT, 0.78);
  // +X (kanan)
  _qN(faces, cols, scales, masks,
    [P(BX0, 0, -BZ0), P(BX0, 0, BZ0), P(BX1, BY, BZ1), P(BX1, BY, -BZ1)],
    [0.97, 0.234, 0], C_XP, 1.0);
  // −X (kiri)
  _qN(faces, cols, scales, masks,
    [P(-BX0, 0, -BZ0), P(-BX0, 0, BZ0), P(-BX1, BY, BZ1), P(-BX1, BY, -BZ1)],
    [-0.97, 0.234, 0], C_XN, 0.86);
  // +Z (depan)
  _qN(faces, cols, scales, masks,
    [P(-BX0, 0, BZ0), P(BX0, 0, BZ0), P(BX1, BY, BZ1), P(-BX1, BY, BZ1)],
    [0, 0.45, 0.89], C_ZP, 0.95);
  // −Z (belakang)
  _qN(faces, cols, scales, masks,
    [P(-BX0, 0, -BZ0), P(BX0, 0, -BZ0), P(BX1, BY, -BZ1), P(-BX1, BY, -BZ1)],
    [0, 0.45, -0.89], C_ZN, 0.8);
}

// ══════════════════════════════════════════════════════════════════════════
// B. ALUR CEKUNG — 2 lubang "dumbbell" di muka atas (R1/R2 bab 288)
// ══════════════════════════════════════════════════════════════════════════
// Outline satu alur = persegi panjang 0.05 (z ±0.3846) + 2 busur bos r 0.07
// di z=±0.45. Titik temu: dz = √(0.07²−0.025²) = 0.0654 → z=±0.3846.
// 26 titik per lubang (2 lurus + 24 busur). Kedalaman alur 0.03 (y 0.32→0.29).

const C_WALL_TOP = '#26302F';
// R5: bevel tepi lubang — O1 (tepi atas) → O2 (dinding)
const C_BEVEL_OUT = '#3C4B4B';
const C_BEVEL_IN = '#141C1C';
const O1_HW = 0.041, O1_R = 0.086;   // tepi atas bodi
const O2_HW = 0.025, O2_R = 0.070;   // tepi dalam (R1 lama)
const GROOVE_DEPTH = 0.03;

function _grooveOutline(cx, hw, r) {
  hw = hw || TRACK_HW; r = r || BOSS_R;
  const dz = Math.sqrt(r * r - hw * hw);      // 0.0654
  const zj = TRACK_Z - dz;                    // 0.3846
  const pts = [];
  pts.push([cx + hw, -zj]);                   // 1) ujung kanan-belakang
  pts.push([cx + hw, zj]);                    // 2) lurus sisi kanan
  // 3) busur bos +Z lewat sisi luar: −69.1° → 249.1° (12 titik)
  const A0 = Math.atan2(-dz, hw);
  const SPAN = Math.PI - 2 * A0;              // 318.2°
  for (let i = 1; i <= 12; i++) {
    const th = A0 + (SPAN * i) / 12;
    pts.push([cx + r * Math.cos(th), TRACK_Z + r * Math.sin(th)]);
  }
  pts.push([cx - hw, -zj]);                   // 4) lurus sisi kiri ke belakang
  // 5) busur bos −Z lewat sisi luar: 110.9° → 429.1° (11 titik; titik ke-12 =
  //    titik awal, tidak diduplikasi)
  const B0 = Math.atan2(dz, -hw);
  for (let i = 1; i <= 11; i++) {
    const th = B0 + (SPAN * i) / 12;
    pts.push([cx + r * Math.cos(th), -TRACK_Z + r * Math.sin(th)]);
  }
  return pts;                                  // 26 titik
}

/** Muka atas bodi (y=0.32) dengan 2 lubang dumbbell — triangulasi earcut. */
function _topFaces(THREE, faces, cols, scales, masks) {
  const sh = new THREE.Shape();
  sh.moveTo(-BX1, -BZ1);
  sh.lineTo(BX1, -BZ1);
  sh.lineTo(BX1, BZ1);
  sh.lineTo(-BX1, BZ1);
  sh.closePath();
  for (const cx of [-TRACK_X, TRACK_X]) {
    const o = _grooveOutline(cx, O1_HW, O1_R);
    const hole = new THREE.Path();
    hole.moveTo(o[0][0], o[0][1]);
    for (let i = 1; i < o.length; i++) hole.lineTo(o[i][0], o[i][1]);
    hole.closePath();
    sh.holes.push(hole);
  }
  const gg = new THREE.ShapeGeometry(sh);
  const pos = gg.getAttribute('position');
  const idx = gg.getIndex();
  if (idx) {
    // ShapeGeometry = INDEXED: triangulasi earcut ada di index buffer.
    for (let i = 0; i + 2 < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      _tN(faces, cols, scales, masks,
        [pos.getX(a), BY, pos.getY(a)],
        [pos.getX(b), BY, pos.getY(b)],
        [pos.getX(c), BY, pos.getY(c)],
        [0, 1, 0], C_TOP, 1.0);
    }
  }
  gg.dispose();
}

/** Dasar alur + dinding + bevel tepi (R2 + R5). */
function _grooveFaces(faces, cols, scales, masks) {
  const yTop = BY;                 // 0.320 tepi atas (O1)
  const yBevel = BY - 0.016;       // 0.304 tepi dalam (O2)
  const yBot = BY - 0.030;         // 0.290 dasar alur
  for (const cx of [-TRACK_X, TRACK_X]) {
    const o1 = _grooveOutline(cx, O1_HW, O1_R);
    const o2 = _grooveOutline(cx, O2_HW, O2_R);
    const n = o2.length;
    // bevel O1(y=0.320) → O2(y=0.304), gradasi #3C4B4B → #141C1C
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a1 = o1[i], b1 = o1[j], a2 = o2[i], b2 = o2[j];
      const mx = (a2[0] + b2[0]) / 2, mz = (a2[1] + b2[1]) / 2;
      _qV(faces, cols, scales, masks,
        [[a1[0], yTop, a1[1]], [b1[0], yTop, b1[1]],
         [b2[0], yBevel, b2[1]], [a2[0], yBevel, a2[1]]],
        [cx - mx, 0.4, -mz],
        [C_BEVEL_OUT, C_BEVEL_OUT, C_BEVEL_IN, C_BEVEL_IN], 1.0);
    }
    // dinding O2(y=0.304) → dasar(y=0.290), gradasi #141C1C → #0A0A0A
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = o2[i], b = o2[j];
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      _qV(faces, cols, scales, masks,
        [[a[0], yBevel, a[1]], [b[0], yBevel, b[1]],
         [b[0], yBot, b[1]], [a[0], yBot, a[1]]],
        [cx - mx, 0, -mz],
        [C_BEVEL_IN, C_BEVEL_IN, C_TRACK, C_TRACK], 1.0);
    }
    // dasar: fan dari pusat alur (star-shaped)
    for (let i = 0; i < n; i++) {
      const a = o2[i], b = o2[(i + 1) % n];
      _tN(faces, cols, scales, masks,
        [cx, yBot, 0], [a[0], yBot, a[1]], [b[0], yBot, b[1]],
        [0, 1, 0], C_TRACK, 1.0);
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════
// D. PANEL INDIKATOR — slab 0.24 × 0.80 × 0.012 (10 triangle, tanpa alas)
// ══════════════════════════════════════════════════════════════════════════

function _panelFaces(faces, cols, scales, masks, hex) {
  const y0 = BY, y1 = BY + PANEL_H;
  const side = 0.8;
  const P = (x, y, z) => [x, y, z];
  // atas
  _qN(faces, cols, scales, masks,
    [P(-PANEL_HX, y1, -PANEL_HZ), P(PANEL_HX, y1, -PANEL_HZ),
     P(PANEL_HX, y1, PANEL_HZ), P(-PANEL_HX, y1, PANEL_HZ)],
    [0, 1, 0], hex, 1.0);
  // +Z / −Z / +X / −X
  _qN(faces, cols, scales, masks,
    [P(-PANEL_HX, y0, PANEL_HZ), P(PANEL_HX, y0, PANEL_HZ),
     P(PANEL_HX, y1, PANEL_HZ), P(-PANEL_HX, y1, PANEL_HZ)],
    [0, 0, 1], hex, side);
  _qN(faces, cols, scales, masks,
    [P(-PANEL_HX, y0, -PANEL_HZ), P(PANEL_HX, y0, -PANEL_HZ),
     P(PANEL_HX, y1, -PANEL_HZ), P(-PANEL_HX, y1, -PANEL_HZ)],
    [0, 0, -1], hex, side);
  _qN(faces, cols, scales, masks,
    [P(PANEL_HX, y0, -PANEL_HZ), P(PANEL_HX, y0, PANEL_HZ),
     P(PANEL_HX, y1, PANEL_HZ), P(PANEL_HX, y1, -PANEL_HZ)],
    [1, 0, 0], hex, side);
  _qN(faces, cols, scales, masks,
    [P(-PANEL_HX, y0, -PANEL_HZ), P(-PANEL_HX, y0, PANEL_HZ),
     P(-PANEL_HX, y1, PANEL_HZ), P(-PANEL_HX, y1, -PANEL_HZ)],
    [-1, 0, 0], hex, side);
}

// ══════════════════════════════════════════════════════════════════════════
// E. PLAKAT SISI — 2 slab mengikuti bidang miring ±X (24 triangle)
// ══════════════════════════════════════════════════════════════════════════

/** x permukaan miring ±X pada ketinggian y. */
function _slopeX(y) {
  return BX0 + (BX1 - BX0) * (y / BY);
}

function _plaqueFaces(faces, cols, scales, masks) {
  const n = [0.974, 0.228, 0];   // normal bidang miring +X (spek E)
  for (const s of [1, -1]) {
    const nx = s * n[0], ny = n[1];
    // 4 sudut DASAR di bidang miring
    const base = [
      [s * _slopeX(PLQ_Y0), PLQ_Y0, -PLQ_HZ],
      [s * _slopeX(PLQ_Y0), PLQ_Y0,  PLQ_HZ],
      [s * _slopeX(PLQ_Y1), PLQ_Y1,  PLQ_HZ],
      [s * _slopeX(PLQ_Y1), PLQ_Y1, -PLQ_HZ],
    ];
    const out = base.map(p => [p[0] + nx * PLQ_OUT, p[1] + ny * PLQ_OUT, p[2]]);
    const P = (q) => [q[0], q[1], q[2]];
    // muka luar
    _qN(faces, cols, scales, masks,
      [P(out[0]), P(out[1]), P(out[2]), P(out[3])], [nx, ny, 0], C_PLAQUE, 1.0);
    // muka dalam (menghadap bodi)
    _qN(faces, cols, scales, masks,
      [P(base[0]), P(base[1]), P(base[2]), P(base[3])], [-nx, -ny, 0], C_PLAQUE, 0.72);
    // 4 sisi tebal. Urutan tepi: 0=bawah (−Y), 1=depan (+Z), 2=atas (+Y),
    // 3=belakang (−Z). Sisi ATAS memakai warna lebih terang (spek E).
    const sideN = [[0, -1, 0], [0, 0, 1], [0, 1, 0], [0, 0, -1]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = base[i], b = base[j], c = out[j], d = out[i];
      _qN(faces, cols, scales, masks,
        [P(a), P(b), P(c), P(d)], sideN[i],
        i === 2 ? C_PLAQUE_TOP : C_PLAQUE, i === 2 ? 1.0 : 0.86);
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════
// F. KAKI PENYANGGA — prisma trapesium, 2 buah (24 triangle)
// ══════════════════════════════════════════════════════════════════════════

function _footFaces(faces, cols, scales, masks, cx, mask) {
  const x0 = cx - FOOT_HX, x1 = cx + FOOT_HX;
  const yb = FOOT_YB, yt = SHAFT_Y;
  const P = (x, y, z) => [x, y, z];
  // muka ±X (trapesium: z melebar di bawah)
  _qN(faces, cols, scales, masks,
    [P(x0, yb, -FOOT_Z0), P(x0, yb, FOOT_Z0), P(x0, yt, FOOT_Z1), P(x0, yt, -FOOT_Z1)],
    [-1, 0, 0], C_FOOT_SIDE, 0.9, mask);
  _qN(faces, cols, scales, masks,
    [P(x1, yb, -FOOT_Z0), P(x1, yb, FOOT_Z0), P(x1, yt, FOOT_Z1), P(x1, yt, -FOOT_Z1)],
    [1, 0, 0], C_FOOT_SIDE, 1.0, mask);
  // muka depan/belakang miring
  _qN(faces, cols, scales, masks,
    [P(x0, yb, FOOT_Z0), P(x1, yb, FOOT_Z0), P(x1, yt, FOOT_Z1), P(x0, yt, FOOT_Z1)],
    [0, 0.2, 0.98], C_FOOT_FB, 0.94, mask);
  _qN(faces, cols, scales, masks,
    [P(x0, yb, -FOOT_Z0), P(x1, yb, -FOOT_Z0), P(x1, yt, -FOOT_Z1), P(x0, yt, -FOOT_Z1)],
    [0, 0.2, -0.98], C_FOOT_FB, 0.8, mask);
  // atas
  _qN(faces, cols, scales, masks,
    [P(x0, yt, -FOOT_Z1), P(x1, yt, -FOOT_Z1), P(x1, yt, FOOT_Z1), P(x0, yt, FOOT_Z1)],
    [0, 1, 0], C_FOOT_TOP, 1.0, mask);
  // alas (menempel bodi; ikut dihitung agar total 24 tri untuk 2 kaki)
  _qN(faces, cols, scales, masks,
    [P(x0, yb, -FOOT_Z0), P(x1, yb, -FOOT_Z0), P(x1, yb, FOOT_Z0), P(x0, yb, FOOT_Z0)],
    [0, -1, 0], C_FOOT_SIDE, 0.7, mask);
}

// ══════════════════════════════════════════════════════════════════════════
// G. SHAFT TUAS — silinder sumbu X, 16 segmen, tanpa tutup (32 triangle)
// ══════════════════════════════════════════════════════════════════════════

function _rgbHex(r, g, b) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

/** Shaft silinder sumbu X, 16 segmen, shading MULUS per-vertex (R7). */
function _shaftFaces(faces, cols, scales, masks) {
  const SEG = 16;
  const x0 = -SHAFT_HL, x1 = SHAFT_HL;
  const colAt = (th) => {
    const t = 0.5 + 0.5 * Math.cos(th);
    return _rgbHex(142 + 58 * t, 146 + 58 * t, 168 + 56 * t);
  };
  for (let i = 0; i < SEG; i++) {
    const th0 = (i / SEG) * Math.PI * 2;
    const th1 = ((i + 1) / SEG) * Math.PI * 2;
    const y0 = SHAFT_Y + SHAFT_R * Math.cos(th0), z0 = SHAFT_R * Math.sin(th0);
    const y1 = SHAFT_Y + SHAFT_R * Math.cos(th1), z1 = SHAFT_R * Math.sin(th1);
    const ny = Math.cos((th0 + th1) / 2);
    const nz = Math.sin((th0 + th1) / 2);
    const c0 = colAt(th0), c1 = colAt(th1);
    _qV(faces, cols, scales, masks,
      [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]],
      [0, ny, nz], [c0, c0, c1, c1], 1.0, 2);
  }
}

// ══════════════════════════════════════════════════════════════════════════
// H. BOLA UJUNG — UV sphere 16 × 8, radius 0.10 (448 triangle)
// ══════════════════════════════════════════════════════════════════════════

function _hexF(base, f) {
  const r = Math.round(parseInt(base.slice(1, 3), 16) * f);
  const g = Math.round(parseInt(base.slice(3, 5), 16) * f);
  const b = Math.round(parseInt(base.slice(5, 7), 16) * f);
  const h = (v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

/** Bola ujung: kutub di SUMBU X, 16 longitude × 12 latitude (352 tri). */
function _ballFaces(faces, cols, scales, masks, cx, hex) {
  const U = 16, V = 12;
  const pt = (i, j) => {
    const ph = Math.PI * i / V;
    const th = 2 * Math.PI * j / U;
    return {
      p: [cx + BALL_R * Math.cos(ph),
          SHAFT_Y + BALL_R * Math.sin(ph) * Math.cos(th),
          BALL_R * Math.sin(ph) * Math.sin(th)],
      ny: Math.sin(ph) * Math.cos(th),
    };
  };
  const fOf = (ny) => (ny >= 0 ? 0.85 + 0.15 * ny : 0.85 + 0.25 * ny);
  const hexOf = (ny) => _hexF(hex, fOf(ny));
  for (let i = 0; i < V; i++) {
    for (let j = 0; j < U; j++) {
      const j2 = (j + 1) % U;
      const a = pt(i, j), b = pt(i, j2), c = pt(i + 1, j2), d = pt(i + 1, j);
      if (i === 0) {
        // kutub luar (φ=0): a=b=titik kutub → pakai (pole, c, d) supaya
        // TIDAK degenerat (R9/R11).
        _tOut(faces, cols, scales, masks, a.p, c.p, d.p,
          [hexOf(a.ny), hexOf(c.ny), hexOf(d.ny)], [cx, SHAFT_Y, 0]);
      } else if (i === V - 1) {
        // kutub dalam (φ=π)
        _tOut(faces, cols, scales, masks, a.p, b.p, d.p,
          [hexOf(a.ny), hexOf(b.ny), hexOf(d.ny)], [cx, SHAFT_Y, 0]);
      } else {
        _qOut(faces, cols, scales, masks,
          [a.p, b.p, c.p, d.p],
          [hexOf(a.ny), hexOf(b.ny), hexOf(c.ny), hexOf(d.ny)],
          [cx, SHAFT_Y, 0]);
      }
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════
// GEOmetri publik
// ══════════════════════════════════════════════════════════════════════════

/** Bodi + alur + bos + plakat (statis).
 *  BAB 302: partMask 1 = BODI (satu-satunya yang boleh dicat); 0 = alur/bos/
 *  plakat (immutable). Alasan: referensi pemilik menunjukkan CAT MENGENAI BODI,
 *  sedangkan shaft tetap perak — kebalikan aturan bab 287-301. */
export function makeBigSwitchHousingGeometry(THREE) {
  _THREE_REF = THREE;
  const faces = [], cols = [], scales = [], masks = [];
  const mark = faces.length;
  _bodyFaces(THREE, faces, cols, scales, masks);
  const afterBody = faces.length;
  _grooveFaces(faces, cols, scales, masks);
  _plaqueFaces(faces, cols, scales, masks);
  for (let i = mark; i < afterBody; i++) masks[i] = 1;   // hanya bodi
  _shiftFaces(faces, mark, Y_OFF, 0);
  return _build(THREE, faces, cols, scales, masks);
}

/** Kaki + shaft (bergerak bersama). BAB 302: partMask 2 = shaft, 3 = kaki;
 *  KEDUANYA immutable (referensi: shaft tetap perak walau bodi dicat). */
export function makeBigSwitchLeverGeometry(THREE) {
  _THREE_REF = THREE;
  const faces = [], cols = [], scales = [], masks = [];
  const mark = faces.length;
  _footFaces(faces, cols, scales, masks, FOOT_X, 3);
  _footFaces(faces, cols, scales, masks, -FOOT_X, 3);
  _shaftFaces(faces, cols, scales, masks);
  _shiftFaces(faces, mark, Y_OFF, 0);
  return _build(THREE, faces, cols, scales, masks);
}

/** Dua bola ujung (warna status). */
export function makeBigSwitchCapsGeometry(THREE, on) {
  _THREE_REF = THREE;
  const faces = [], cols = [], scales = [], masks = [];
  const mark = faces.length;
  const hex = on ? BS_GREEN : BS_RED;
  _ballFaces(faces, cols, scales, masks, BALL_X, hex);
  _ballFaces(faces, cols, scales, masks, -BALL_X, hex);
  _shiftFaces(faces, mark, Y_OFF, 0);
  return _build(THREE, faces, cols, scales, masks);
}

/** Panel indikator (warna status). */
export function makeBigSwitchIndicatorGeometry(THREE, on) {
  _THREE_REF = THREE;
  const faces = [], cols = [], scales = [], masks = [];
  const mark = faces.length;
  _panelFaces(faces, cols, scales, masks, on ? BS_GREEN : BS_RED);
  _shiftFaces(faces, mark, Y_OFF, 0);
  return _build(THREE, faces, cols, scales, masks);
}

/** Gabungan statis (ikon / ghost / pratinjau). */
export function makeBigSwitchGeometry(THREE, state) {
  _THREE_REF = THREE;
  const on = state === 'on';
  const faces = [], cols = [], scales = [], masks = [];
  const hex = on ? BS_GREEN : BS_RED;
  _bodyFaces(THREE, faces, cols, scales, masks);
  _grooveFaces(faces, cols, scales, masks);
  _plaqueFaces(faces, cols, scales, masks);
  _panelFaces(faces, cols, scales, masks, hex);
  const markL = faces.length;
  _footFaces(faces, cols, scales, masks, FOOT_X);
  _footFaces(faces, cols, scales, masks, -FOOT_X);
  _shaftFaces(faces, cols, scales, masks);
  _ballFaces(faces, cols, scales, masks, BALL_X, hex);
  _ballFaces(faces, cols, scales, masks, -BALL_X, hex);
  _shiftFaces(faces, 0, Y_OFF, 0);
  _shiftFaces(faces, markL, 0, on ? BS_ON_Z : BS_OFF_Z);
  return _build(THREE, faces, cols, scales, masks);
}

// ══════════════════════════════════════════════════════════════════════════
// FASE 2 — mekanik: toggle, animasi geser, ganti warna di progres 0.5
// ══════════════════════════════════════════════════════════════════════════

function _buangAnak(block, flag) {
  const buang = [];
  block.children.forEach((c) => {
    if (c.userData && c.userData[flag]) buang.push(c);
  });
  buang.forEach((c) => {
    block.remove(c);
    try { c.traverse((n) => { if (n.geometry) n.geometry.dispose(); }); } catch (e) {}
  });
}

/** Warnai ulang geometri status memakai shadeFactor (sisi 80%, bola 0.6–1.0). */
function _recolorState(THREE, g, hex) {
  if (!g) return;
  const c = g.getAttribute('color');
  if (!c) return;
  const shade = g.getAttribute('shadeFactor');
  const col = new THREE.Color(hex);
  for (let i = 0; i < c.count; i++) {
    const s = shade ? shade.getX(i) : 1;
    c.setXYZ(i, Math.min(1, col.r * s), Math.min(1, col.g * s), Math.min(1, col.b * s));
  }
  c.needsUpdate = true;
}

export function setBigSwitchState(THREE, block, on) {
  const st = block && block.userData && block.userData.bs;
  if (!st) return;
  st.on = !!on;
  // BAB 300: target per blok (blok hasil cermin punya tanda berlawanan).
  st.target = on
    ? (typeof st.onZ === 'number' ? st.onZ : BS_ON_Z)
    : (typeof st.offZ === 'number' ? st.offZ : BS_OFF_Z);
  st.pendingColor = !!on;
  // Bila tidak ada gerak (sudah di target), warna langsung diterapkan.
  if (Math.abs(st.z - st.target) < 1e-6) {
    _recolorState(THREE, st.caps && st.caps.geometry, on ? BS_GREEN : BS_RED);
    _recolorState(THREE, st.indicator && st.indicator.geometry, on ? BS_GREEN : BS_RED);
    st.colorShown = !!on;
    st.pendingColor = null;
  }
}

export function attachBigSwitchParts(THREE, block, on, _hitungHitbox = true) {
  _THREE_REF = THREE;
  if (!block || !block.userData) return null;
  _buangAnak(block, 'isBigSwitchLever');
  _buangAnak(block, 'isBigSwitchIndicator');

  const lama = block.geometry;
  const hg = makeBigSwitchHousingGeometry(THREE);
  block.geometry = hg;
  try { if (lama && lama !== hg && lama.dispose) lama.dispose(); } catch (e) {}

  const z0 = on ? BS_ON_Z : BS_OFF_Z;
  const lever = new THREE.Mesh(makeBigSwitchLeverGeometry(THREE), block.material);
  lever.userData.isBigSwitchLever = true;
  lever.position.set(0, 0, z0);
  lever.castShadow = true;
  lever.receiveShadow = true;
  const caps = new THREE.Mesh(makeBigSwitchCapsGeometry(THREE, !!on), block.material);
  caps.userData.isBigSwitchCaps = true;
  lever.add(caps);
  block.add(lever);

  const ind = new THREE.Mesh(makeBigSwitchIndicatorGeometry(THREE, !!on), block.material);
  ind.userData.isBigSwitchIndicator = true;
  ind.castShadow = true;
  ind.receiveShadow = true;
  block.add(ind);

  block.userData.isBigSwitch = true;
  // ATURAN MUTLAK PEMILIK (2026-12-15): hitbox fisika = bentuk TERLIHAT.
  // Housing hanya 0.32 tinggi; tuas + indikator menonjol sampai 0.623.
  // Maksimum PER SUMBU dari kedua keadaan (jangan gabungkan OFF+ON).
  // _hitungHitbox=false mencegah rekursi: panggilan dalam hanya untuk mengukur.
  if (_hitungHitbox) try {
    const uk = [0, 0, 0];
    for (const st of [false, true]) {
      const tmp = new THREE.Mesh(makeBigSwitchGeometry(THREE, st ? 'on' : 'off'), new THREE.MeshBasicMaterial());
      tmp.userData = { blockSlug: NSI_BS_SLUG, anchored: true };
      attachBigSwitchParts(THREE, tmp, st, false);
      tmp.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(tmp);
      const sz = new THREE.Vector3(); bb.getSize(sz);
      uk[0] = Math.max(uk[0], sz.x); uk[1] = Math.max(uk[1], sz.y); uk[2] = Math.max(uk[2], sz.z);
      tmp.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    if (uk[0] > 0) block.userData.__hitboxSize = uk;
  } catch (e) {}
  // BAB 300: `onZ`/`offZ` per blok (blok hasil cermin bertanda balik).
  block.userData.bs = {
    on: !!on, z: z0, target: z0, colorShown: !!on, pendingColor: null,
    onZ: BS_ON_Z, offZ: BS_OFF_Z,
    lever, caps, indicator: ind,
  };

  const _pc = block.material && block.material.userData && block.material.userData.paintColor;
  if (_pc) {
    try { paintBigSwitch(THREE, block, _pc); } catch (e) {}
  }
  return lever;
}

export function getBigSwitchLever(block) {
  if (!block) return null;
  for (let i = 0; i < block.children.length; i++) {
    const c = block.children[i];
    if (c.userData && c.userData.isBigSwitchLever) return c;
  }
  return null;
}

/** CAT — BAB 302: allowlist = BODI saja (partMask 1, cakupan 100%).
 *  Shaft (2), kaki (3), alur/bos/plakat (0), bola & panel indikator tidak
 *  boleh berubah. Ini kebalikan aturan bab 287-301 dan mengikuti referensi
 *  pemilik: bodi biru, shaft tetap perak. */
export const BS_PAINT_PARTS = Object.freeze([1]);   // 1 = bodi frustum

export function paintBigSwitch(THREE, block, hex) {
  if (!block || !hex) return false;
  const g = block.geometry;
  const part = g && g.getAttribute ? g.getAttribute('partMask') : null;
  const c = g && g.getAttribute ? g.getAttribute('color') : null;
  if (!part || !c) return false;
  // Shading per sisi (spek Claude): unlit vertex-color tidak punya cahaya, jadi
  // gradasi harus ditanam. Referensi: atas 1,00 · sisi panjang (±X) 0,75 ·
  // sisi ujung (±Z) 0,85 · bawah 0,55.
  const nrm = g.getAttribute('normal');
  const col = new THREE.Color(hex);
  let touched = false;
  for (let i = 0; i < c.count; i++) {
    if (part.getX(i) !== 1) continue;
    let s = 1;
    if (nrm) {
      const ny = nrm.getY(i), nx = Math.abs(nrm.getX(i)), nz = Math.abs(nrm.getZ(i));
      s = ny > 0.7 ? 1.0 : (ny < -0.7 ? 0.55 : (nx >= nz ? 0.75 : 0.85));
    }
    c.setXYZ(i, Math.min(1, col.r * s), Math.min(1, col.g * s), Math.min(1, col.b * s));
    touched = true;
  }
  if (touched) c.needsUpdate = true;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  for (const m of mats) {
    if (!m) continue;
    m.userData = m.userData || {};
    m.userData.paintColor = hex;
  }
  return touched;
}

/** Nama lama dipertahankan agar impor lama tidak pecah; kini mengecat BODI. */
export const paintBigSwitchLever = paintBigSwitch;

function _nowMs() {
  return (typeof performance !== 'undefined' && performance.now)
    ? performance.now() : Date.now();
}

/** Animasi: ease-in-out kubik 420 ms; warna status berganti di progres 0.5. */
export function stepBigSwitch(block) {
  const st = block && block.userData && block.userData.bs;
  if (!st) return;
  const lever = st.lever || getBigSwitchLever(block);
  if (!lever) return;
  st.lever = lever;

  if (!st.tw || st.tw.to !== st.target) {
    if (Math.abs(st.z - st.target) < 1e-6) {
      st.z = st.target;
      st.tw = null;
      lever.position.z = st.z;
      return;
    }
    st.tw = { from: st.z, to: st.target, t0: _nowMs() };
  }

  const k = Math.min(1, (_nowMs() - st.tw.t0) / BS_ANIM_MS);
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  st.z = st.tw.from + (st.tw.to - st.tw.from) * e;

  // Ganti warna panel + bola tepat di progres 0.5 (spek I).
  if (k >= 0.5 && st.pendingColor !== null && st.pendingColor !== undefined) {
    const hex = st.pendingColor ? BS_GREEN : BS_RED;
    if (st.caps && st.caps.geometry) _recolorState(_THREE_REF, st.caps.geometry, hex);
    if (st.indicator && st.indicator.geometry) _recolorState(_THREE_REF, st.indicator.geometry, hex);
    st.colorShown = st.pendingColor;
    st.pendingColor = null;
  }

  if (k >= 1) {
    st.z = st.tw.to;
    st.tw = null;
    if (st.pendingColor !== null && st.pendingColor !== undefined) {
      const hex = st.pendingColor ? BS_GREEN : BS_RED;
      if (st.caps && st.caps.geometry) _recolorState(_THREE_REF, st.caps.geometry, hex);
      if (st.indicator && st.indicator.geometry) _recolorState(_THREE_REF, st.indicator.geometry, hex);
      st.colorShown = st.pendingColor;
      st.pendingColor = null;
    }
  }
  lever.position.z = st.z;
}
