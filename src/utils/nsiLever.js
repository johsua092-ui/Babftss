// ══════════════════════════════════════════════════════════════════════════
// nsiLever.js — NSI LEVEL 3 #44 "LEVER" (bab 295, redesain bab 296)
// ══════════════════════════════════════════════════════════════════════════
// DATABASE: "44.) Lever : tingginya 3.3 studs, panjang kanan kirinya 3.3
// studs, lebar depan belakangnya 0.8 studs" → blok (1 blok = 2 studs):
// envelope bodi X 1.65 · Y 1.65 · Z 0.40.
//
// SPEC FINAL CLAUDE R1 (2026-12-01), dieksekusi 100%:
//   · Bodi tombstone: persegi + setengah lingkaran r 0.825 selebar bodi,
//     sandwich 4 solid pada Z: pelat depan [0.08,0.20], pelat belakang
//     [-0.20,-0.08], inti alur inset 0.06 [-0.08,0.08], lantai.
//   · Tuas berporos di (0,0,0) — pusat busur. Batang balok s 0.60..1.52,
//     lebar 0.30, tebal 0.12. Ujung s 1.52..1.82, lebar 0.40, tebal 0.18.
//   · OFF +45° (ujung kiri atas, MERAH), ON −45° (ujung kanan atas, HIJAU).
//   · Tepat 6 solid: 4 bodi + batang + ujung. Tanpa hub/plinth/pilar/plakat.
//
// MEKANIK: klik (di luar tool Binding) = toggle; animasi rotasi 420 ms
// ease-in-out; warna ujung berganti pada progres 0.5.
// PERAN BINDING: INPUT (sumber sinyal), didaftarkan di ROLE_BY_SLUG.
// ══════════════════════════════════════════════════════════════════════════

export const NSI_LV_SLUG = 'lever';
export const NSI_LV_NAME = 'Lever';
export const NSI_LV_SIZE = [2.253, 2.253, 0.40];

// Warna status ujung tuas (spec Claude: merah/hijau jenuh).
export const LV_RED = '#E40000';
export const LV_GREEN = '#00DC14';

// ── palet bodi (spec B6) ──
const C_PLATE_OUT = '#0A121C';   // muka luar pelat (Z ±0.20)
const C_PLATE_RIM = '#101C2B';   // tepi pelat (sisi X, busur, bawah)
const C_PLATE_IN = '#070D14';    // muka dalam pelat di alur (Z ±0.08)
const C_FLOOR = '#0B141F';       // lantai alur
const C_CORE = '#3D3A2B';        // inti alur (rim busur & sisi)
const C_BAR_FACE = '#7C7762';    // batang, wajah ±Z
const C_BAR_SIDE = '#5F5B49';    // batang, wajah sisi
const C_TIP_RED_FACE = '#E40000', C_TIP_RED_SIDE = '#B00000', C_TIP_RED_TOP = '#FF1A1A';
const C_TIP_GRN_FACE = '#00DC14', C_TIP_GRN_SIDE = '#00AA0F', C_TIP_GRN_TOP = '#1CF030';

// ── ukuran bodi ──
const BX = 0.825;        // setengah lebar bodi
const BY_BOT = -0.825;   // dasar
const BY_TOP = 0.825;    // puncak busur
const BZ = 0.20;         // setengah tebal
const ARC_R = 0.825;     // radius busur = selebar bodi
const ARC_SEG = 24;      // 7.5° per segmen
const PLATE_T = 0.12;    // tebal pelat
const INNER_Z = 0.08;    // batas inti alur
const INSET = 0.06;      // inti diinset dari tepi bodi
const FLOOR_TOP = -0.755; // lantai alur (dasar inti)

// ── tuas ──
const BAR_S0 = 0.60, BAR_S1 = 1.52;   // batang sepanjang sumbu lokal +Y
const BAR_HW = 0.15, BAR_HT = 0.06;   // lebar 0.30, tebal 0.12
const TIP_S1 = 1.82;                  // ujung s 1.52..1.82
const TIP_HW = 0.20, TIP_HT = 0.09;   // lebar 0.40, tebal 0.18

// OFF = miring kiri (merah), ON = miring kanan (hijau).
export const LV_OFF_TILT = 45 * Math.PI / 180;
export const LV_ON_TILT = -45 * Math.PI / 180;
export const LV_ANIM_MS = 420;

// bbox untuk offset penempatan dan HITBOX fisika.
// ATURAN MUTLAK PEMILIK (2026-12-15): "ikut bentuk yang terlihat aja dulu, nanti
// user kaget kalau gak sama dengan apa yang dilihatnya". Tuas menonjol di luar
// bodi (terukur bbox terlihat 2.253 x 2.253 x 0.40 pada OFF maupun ON), jadi
// hitbox WAJIB mengikuti yang TERLIHAT, bukan bodi 1.65.
export const LV_BBOX = [2.253, 2.253, 0.40];

// ══════════════════════════════════════════════════════════════════════════
// PRIMITIF
// ══════════════════════════════════════════════════════════════════════════

function _qN(faces, cols, scales, masks, pts, n, hex, shade, mask) {
  const [a, b, c] = pts;
  const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
  const v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
  const cr = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  const dot = cr[0]*n[0] + cr[1]*n[1] + cr[2]*n[2];
  faces.push(dot >= 0 ? pts : [pts[0], pts[3], pts[2], pts[1]]);
  cols.push(hex);
  scales.push(shade == null ? 1 : shade);
  masks.push(mask ? 1 : 0);
}

function _tN(faces, cols, scales, masks, p0, p1, p2, n, hex, shade, mask) {
  const u = [p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2]];
  const v = [p2[0]-p0[0], p2[1]-p0[1], p2[2]-p0[2]];
  const cr = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  const dot = cr[0]*n[0] + cr[1]*n[1] + cr[2]*n[2];
  faces.push(dot >= 0 ? [p0, p1, p2] : [p0, p2, p1]);
  cols.push(hex);
  scales.push(shade == null ? 1 : shade);
  masks.push(mask ? 1 : 0);
}

function _box(faces, cols, scales, masks, x0, x1, y0, y1, z0, z1, hex, mask, skipZ) {
  const P = (x, y, z) => [x, y, z];
  if (!skipZ) {
    _qN(faces, cols, scales, masks, [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], [0,0,1], hex, 1, mask);
    _qN(faces, cols, scales, masks, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y1,z0), P(x0,y1,z0)], [0,0,-1], hex, 1, mask);
  }
  _qN(faces, cols, scales, masks, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], [0,-1,0], hex, 1, mask);
  _qN(faces, cols, scales, masks, [P(x0,y1,z0), P(x1,y1,z0), P(x1,y1,z1), P(x0,y1,z1)], [0,1,0], hex, 1, mask);
  _qN(faces, cols, scales, masks, [P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], [-1,0,0], hex, 1, mask);
  _qN(faces, cols, scales, masks, [P(x1,y0,z0), P(x1,y0,z1), P(x1,y1,z1), P(x1,y1,z0)], [1,0,0], hex, 1, mask);
}

function _paint(THREE, g, faces, cols, scales, masks) {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const bar = new Float32Array(pos.count);
  const shade = new Float32Array(pos.count);
  let vi = 0;
  for (let f = 0; f < faces.length; f++) {
    const c = new THREE.Color(cols[f]);
    const sc = scales[f];
    const vCnt = faces[f].length === 4 ? 6 : 3;
    for (let k = 0; k < vCnt; k++) {
      col[vi*3] = Math.min(1, c.r*sc);
      col[vi*3+1] = Math.min(1, c.g*sc);
      col[vi*3+2] = Math.min(1, c.b*sc);
      bar[vi] = masks[f] ? 1 : 0;
      shade[vi] = sc;
      vi++;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('barMask', new THREE.BufferAttribute(bar, 1));
  // BAB 301: partMask 1 = batang tuas (satu-satunya bagian yang boleh dicat).
  const part = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) part[i] = bar[i] >= 0.5 ? 1 : 0;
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

// ── profil tombstone ──────────────────────────────────────────────────────
// Titik CCW dilihat dari +Z: dasar kiri → dasar kanan → sisi kanan →
// busur 180° (24 segmen) → sisi kiri. `inset` mengecilkan profil.
function _profile(hw, bot, r, inset) {
  const w = hw - inset, b = bot + inset, rr = r - inset;
  const pts = [[-w, b], [w, b], [w, 0]];
  for (let i = 1; i <= ARC_SEG; i++) {
    const a = Math.PI * (i / ARC_SEG);
    pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
  }
  return pts; // titik terakhir = (-w, 0)
}

// Sisi tepi (rim) sepanjang batas profil antara z0..z1.
function _rim(faces, cols, scales, masks, pts, z0, z1, hex, skipEdge) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    if (skipEdge != null && i === skipEdge) continue;
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = dy / len, ny = -dx / len; // normal luar (profil CCW)
    _qN(faces, cols, scales, masks,
      [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]],
      [nx, ny, 0], hex, 1);
  }
}

// Tutup profil (fan) pada satu bidang Z; `flip` untuk normal -Z.
function _cap(faces, cols, scales, masks, pts, z, hex, flip) {
  const n = pts.length;
  for (let i = 1; i < n - 1; i++) {
    const p0 = [pts[0][0], pts[0][1], z];
    const p1 = [pts[i][0], pts[i][1], z];
    const p2 = [pts[i + 1][0], pts[i + 1][1], z];
    _tN(faces, cols, scales, masks, p0, p1, p2, [0, 0, flip ? -1 : 1], hex, 1);
  }
}

// ══════════════════════════════════════════════════════════════════════════
// BODI — 4 solid sandwich (Claude B2)
// ══════════════════════════════════════════════════════════════════════════

function _housingFaces(faces, cols, scales, masks) {
  const prof = _profile(BX, BY_BOT, ARC_R, 0);
  const profIn = _profile(BX, BY_BOT, ARC_R, INSET);

  // 1) Pelat depan: Z [0.08, 0.20]
  _cap(faces, cols, scales, masks, prof, BZ, C_PLATE_OUT, false);
  _cap(faces, cols, scales, masks, prof, INNER_Z, C_PLATE_IN, true);
  _rim(faces, cols, scales, masks, prof, INNER_Z, BZ, C_PLATE_RIM);

  // 2) Pelat belakang: Z [-0.20, -0.08]
  _cap(faces, cols, scales, masks, prof, -BZ, C_PLATE_OUT, true);
  _cap(faces, cols, scales, masks, prof, -INNER_Z, C_PLATE_IN, false);
  _rim(faces, cols, scales, masks, prof, -BZ, -INNER_Z, C_PLATE_RIM);

  // 3) Inti alur: rim saja (tanpa tutup; tertutup pelat).
  //    Lewati tepi bawah (indeks 0) karena menempel lantai.
  _rim(faces, cols, scales, masks, profIn, -INNER_Z, INNER_Z, C_CORE, 0);

  // 4) Lantai: X ±0.825, Y [-0.825,-0.755], Z ±0.08.
  //    Tanpa muka ±Z (menempel muka dalam pelat) → tanpa z-fighting.
  _box(faces, cols, scales, masks, -BX, BX, BY_BOT, FLOOR_TOP, -INNER_Z, INNER_Z,
       C_FLOOR, 0, true);
}

export function makeLeverHousingGeometry(THREE) {
  const faces = [], cols = [], scales = [], masks = [];
  _housingFaces(faces, cols, scales, masks);
  return _build(THREE, faces, cols, scales, masks);
}

// ══════════════════════════════════════════════════════════════════════════
// TUAS — balok (barMask) + ujung warna status
// ══════════════════════════════════════════════════════════════════════════

/** Batang tuas (origin = poros, memanjang +Y lokal), s 0.60..1.52. */
export function makeLeverArmGeometry(THREE) {
  const faces = [], cols = [], scales = [], masks = [];
  // Muka ±Z (lebar), lalu sisi ±X + kedua ujung.
  const P = (x, y, z) => [x, y, z];
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,BAR_HT), P(BAR_HW,BAR_S0,BAR_HT),
      P(BAR_HW,BAR_S1,BAR_HT), P(-BAR_HW,BAR_S1,BAR_HT)], [0,0,1], C_BAR_FACE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,-BAR_HT), P(BAR_HW,BAR_S0,-BAR_HT),
      P(BAR_HW,BAR_S1,-BAR_HT), P(-BAR_HW,BAR_S1,-BAR_HT)], [0,0,-1], C_BAR_FACE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,-BAR_HT), P(-BAR_HW,BAR_S0,BAR_HT),
      P(-BAR_HW,BAR_S1,BAR_HT), P(-BAR_HW,BAR_S1,-BAR_HT)], [-1,0,0], C_BAR_SIDE, 1, 1);
  _qN(faces, cols, scales, masks, [P(BAR_HW,BAR_S0,-BAR_HT), P(BAR_HW,BAR_S0,BAR_HT),
      P(BAR_HW,BAR_S1,BAR_HT), P(BAR_HW,BAR_S1,-BAR_HT)], [1,0,0], C_BAR_SIDE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,-BAR_HT), P(BAR_HW,BAR_S0,-BAR_HT),
      P(BAR_HW,BAR_S0,BAR_HT), P(-BAR_HW,BAR_S0,BAR_HT)], [0,-1,0], C_BAR_SIDE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S1,-BAR_HT), P(BAR_HW,BAR_S1,-BAR_HT),
      P(BAR_HW,BAR_S1,BAR_HT), P(-BAR_HW,BAR_S1,BAR_HT)], [0,1,0], C_BAR_SIDE, 1, 1);
  return _build(THREE, faces, cols, scales, masks);
}

/** Ujung tuas berwarna status, s 1.52..1.82. */
export function makeLeverTipGeometry(THREE, on) {
  const faces = [], cols = [], scales = [], masks = [];
  const P = (x, y, z) => [x, y, z];
  const fFace = on ? C_TIP_GRN_FACE : C_TIP_RED_FACE;
  const fSide = on ? C_TIP_GRN_SIDE : C_TIP_RED_SIDE;
  const fTop  = on ? C_TIP_GRN_TOP : C_TIP_RED_TOP;
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,TIP_HT), P(TIP_HW,BAR_S1,TIP_HT),
      P(TIP_HW,TIP_S1,TIP_HT), P(-TIP_HW,TIP_S1,TIP_HT)], [0,0,1], fFace, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,-TIP_HT), P(TIP_HW,BAR_S1,-TIP_HT),
      P(TIP_HW,TIP_S1,-TIP_HT), P(-TIP_HW,TIP_S1,-TIP_HT)], [0,0,-1], fFace, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,-TIP_HT), P(-TIP_HW,BAR_S1,TIP_HT),
      P(-TIP_HW,TIP_S1,TIP_HT), P(-TIP_HW,TIP_S1,-TIP_HT)], [-1,0,0], fSide, 1, 0);
  _qN(faces, cols, scales, masks, [P(TIP_HW,BAR_S1,-TIP_HT), P(TIP_HW,BAR_S1,TIP_HT),
      P(TIP_HW,TIP_S1,TIP_HT), P(TIP_HW,TIP_S1,-TIP_HT)], [1,0,0], fSide, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,-TIP_HT), P(TIP_HW,BAR_S1,-TIP_HT),
      P(TIP_HW,BAR_S1,TIP_HT), P(-TIP_HW,BAR_S1,TIP_HT)], [0,-1,0], fSide, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,TIP_S1,-TIP_HT), P(TIP_HW,TIP_S1,-TIP_HT),
      P(TIP_HW,TIP_S1,TIP_HT), P(-TIP_HW,TIP_S1,TIP_HT)], [0,1,0], fTop, 1, 0);
  return _build(THREE, faces, cols, scales, masks);
}

/** Dipertahankan agar impor lama tidak pecah — spec: tanpa hub. */
export function makeLeverHubGeometry(THREE) {
  return new THREE.BufferGeometry();
}

function _rotateFaces(faces, from, a) {
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let f = from; f < faces.length; f++) {
    for (const p of faces[f]) {
      const x = p[0], y = p[1];
      p[0] = x * ca - y * sa;
      p[1] = x * sa + y * ca;
    }
  }
}

/** Gabungan statis untuk ikon/ghost. */
export function makeLeverGeometry(THREE, state) {
  THREE_REF = THREE;
  const on = state === 'on';
  const faces = [], cols = [], scales = [], masks = [];
  _housingFaces(faces, cols, scales, masks);
  const mark = faces.length;

  // Batang
  const P = (x, y, z) => [x, y, z];
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,BAR_HT), P(BAR_HW,BAR_S0,BAR_HT),
      P(BAR_HW,BAR_S1,BAR_HT), P(-BAR_HW,BAR_S1,BAR_HT)], [0,0,1], C_BAR_FACE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,-BAR_HT), P(BAR_HW,BAR_S0,-BAR_HT),
      P(BAR_HW,BAR_S1,-BAR_HT), P(-BAR_HW,BAR_S1,-BAR_HT)], [0,0,-1], C_BAR_FACE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,-BAR_HT), P(-BAR_HW,BAR_S0,BAR_HT),
      P(-BAR_HW,BAR_S1,BAR_HT), P(-BAR_HW,BAR_S1,-BAR_HT)], [-1,0,0], C_BAR_SIDE, 1, 1);
  _qN(faces, cols, scales, masks, [P(BAR_HW,BAR_S0,-BAR_HT), P(BAR_HW,BAR_S0,BAR_HT),
      P(BAR_HW,BAR_S1,BAR_HT), P(BAR_HW,BAR_S1,-BAR_HT)], [1,0,0], C_BAR_SIDE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S0,-BAR_HT), P(BAR_HW,BAR_S0,-BAR_HT),
      P(BAR_HW,BAR_S0,BAR_HT), P(-BAR_HW,BAR_S0,BAR_HT)], [0,-1,0], C_BAR_SIDE, 1, 1);
  _qN(faces, cols, scales, masks, [P(-BAR_HW,BAR_S1,-BAR_HT), P(BAR_HW,BAR_S1,-BAR_HT),
      P(BAR_HW,BAR_S1,BAR_HT), P(-BAR_HW,BAR_S1,BAR_HT)], [0,1,0], C_BAR_SIDE, 1, 1);

  // Ujung
  const fFace = on ? C_TIP_GRN_FACE : C_TIP_RED_FACE;
  const fSide = on ? C_TIP_GRN_SIDE : C_TIP_RED_SIDE;
  const fTop  = on ? C_TIP_GRN_TOP : C_TIP_RED_TOP;
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,TIP_HT), P(TIP_HW,BAR_S1,TIP_HT),
      P(TIP_HW,TIP_S1,TIP_HT), P(-TIP_HW,TIP_S1,TIP_HT)], [0,0,1], fFace, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,-TIP_HT), P(TIP_HW,BAR_S1,-TIP_HT),
      P(TIP_HW,TIP_S1,-TIP_HT), P(-TIP_HW,TIP_S1,-TIP_HT)], [0,0,-1], fFace, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,-TIP_HT), P(-TIP_HW,BAR_S1,TIP_HT),
      P(-TIP_HW,TIP_S1,TIP_HT), P(-TIP_HW,TIP_S1,-TIP_HT)], [-1,0,0], fSide, 1, 0);
  _qN(faces, cols, scales, masks, [P(TIP_HW,BAR_S1,-TIP_HT), P(TIP_HW,BAR_S1,TIP_HT),
      P(TIP_HW,TIP_S1,TIP_HT), P(TIP_HW,TIP_S1,-TIP_HT)], [1,0,0], fSide, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,BAR_S1,-TIP_HT), P(TIP_HW,BAR_S1,-TIP_HT),
      P(TIP_HW,BAR_S1,TIP_HT), P(-TIP_HW,BAR_S1,TIP_HT)], [0,-1,0], fSide, 1, 0);
  _qN(faces, cols, scales, masks, [P(-TIP_HW,TIP_S1,-TIP_HT), P(TIP_HW,TIP_S1,-TIP_HT),
      P(TIP_HW,TIP_S1,TIP_HT), P(-TIP_HW,TIP_S1,TIP_HT)], [0,1,0], fTop, 1, 0);

  _rotateFaces(faces, mark, on ? LV_ON_TILT : LV_OFF_TILT);
  return _build(THREE, faces, cols, scales, masks);
}

/**
 * Geometri untuk HITBOX fisika = SELURUH yang terlihat (bodi + tuas + ujung
 * tuas pada kedua sudut), bukan hanya bodi.
 * ATURAN MUTLAK PEMILIK (2026-12-15): "ikut bentuk yang terlihat aja dulu,
 * nanti user kaget kalau gak sama dengan apa yang dilihatnya ... begitu juga
 * dengan NSI level 3 mendatang".
 * Bodi saja = 1.65 x 1.65 x 0.40, padahal yang terlihat 2.253 x 2.253 x 0.40
 * -> blok tampak tidak menyentuh padahal bersentuhan.
 */
export function makeLeverHitboxGeometry(THREE) {
  // ⚠️ JEBAKAN (terukur): menggabungkan geometri OFF + ON menghasilkan 2.857 -
  // tuas TIDAK PERNAH berada di dua posisi sekaligus, jadi gabungan itu membuat
  // "dinding tak terlihat" 0.3 di kedua sisi. Yang benar: maksimum PER SUMBU
  // dari kedua keadaan (= 2.253, persis bentuk saat dilihat).
  const ukuran = [0, 0, 0];
  let geo = null;
  for (const on of [false, true]) {
    const g = makeLeverGeometry(THREE, on ? 'on' : 'off');
    if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    ukuran[0] = Math.max(ukuran[0], bb.max.x - bb.min.x);
    ukuran[1] = Math.max(ukuran[1], bb.max.y - bb.min.y);
    ukuran[2] = Math.max(ukuran[2], bb.max.z - bb.min.z);
    if (!geo) geo = g; else g.dispose();
  }
  if (!geo) return makeLeverGeometry(THREE, 'off');
  geo.userData.ukuranTerlihat = ukuran;
  return geo;
}

// ══════════════════════════════════════════════════════════════════════════
// RUNTIME
// ══════════════════════════════════════════════════════════════════════════

function _buangAnak(block, flag) {
  const buang = [];
  block.children.forEach(c => { if (c.userData && c.userData[flag]) buang.push(c); });
  buang.forEach(c => {
    block.remove(c);
    try { c.traverse(n => { if (n.geometry) n.geometry.dispose(); }); } catch (e) {}
  });
}

function _recolor(THREE, g, hex) {
  if (!g) return;
  const c = g.getAttribute('color');
  if (!c) return;
  const shade = g.getAttribute('shadeFactor');
  const col = new THREE.Color(hex);
  for (let i = 0; i < c.count; i++) {
    const s = shade ? shade.getX(i) : 1;
    c.setXYZ(i, Math.min(1, col.r*s), Math.min(1, col.g*s), Math.min(1, col.b*s));
  }
  c.needsUpdate = true;
}

export function attachLeverParts(THREE, block, on) {
  THREE_REF = THREE;
  if (!block || !block.userData) return null;
  _buangAnak(block, 'isLeverArm');
  _buangAnak(block, 'isLeverTip');

  const lama = block.geometry;
  const hg = makeLeverHousingGeometry(THREE);
  block.geometry = hg;
  try { if (lama && lama !== hg && lama.dispose) lama.dispose(); } catch (e) {}

  const group = new THREE.Group();
  group.userData.isLeverArm = true;
  group.position.set(0, 0, 0);
  group.rotation.z = on ? LV_ON_TILT : LV_OFF_TILT;

  const bar = new THREE.Mesh(makeLeverArmGeometry(THREE), block.material);
  bar.userData.isLeverBar = true;
  const tip = new THREE.Mesh(makeLeverTipGeometry(THREE, !!on), block.material);
  tip.userData.isLeverTip = true;

  group.add(bar, tip);
  block.add(group);

  // ATURAN MUTLAK PEMILIK (2026-12-15): hitbox = yang TERLIHAT (bodi + tuas).
  // Ukuran lokal (belum di-scale); physicsRapier mengalikannya dengan scale.
  try {
    const hg2 = makeLeverHitboxGeometry(THREE);
    const uk = hg2 && (hg2.userData.ukuranTerlihat || (hg2.boundingBox && [
      hg2.boundingBox.max.x - hg2.boundingBox.min.x,
      hg2.boundingBox.max.y - hg2.boundingBox.min.y,
      hg2.boundingBox.max.z - hg2.boundingBox.min.z]));
    if (uk) block.userData.__hitboxSize = uk;
    if (hg2 && hg2.dispose) hg2.dispose();
  } catch (e) {}

  block.userData.isLever = true;
  // BAB 300: `onAngle`/`offAngle` per blok (blok hasil cermin bertanda balik).
  block.userData.lv = {
    on: !!on, angle: on ? LV_ON_TILT : LV_OFF_TILT,
    target: on ? LV_ON_TILT : LV_OFF_TILT,
    colorShown: !!on, pendingColor: null,
    onAngle: LV_ON_TILT, offAngle: LV_OFF_TILT,
    group, bar, tip,
  };

  const pc = block.material && block.material.userData && block.material.userData.paintColor;
  if (pc) { try { paintLeverBar(THREE, block, pc); } catch (e) {} }
  return group;
}

export function setLeverState(THREE, block, on) {
  const st = block && block.userData && block.userData.lv;
  if (!st) return;
  st.on = !!on;
  // BAB 300: target per blok (blok hasil cermin punya tanda berlawanan).
  st.target = on
    ? (typeof st.onAngle === 'number' ? st.onAngle : LV_ON_TILT)
    : (typeof st.offAngle === 'number' ? st.offAngle : LV_OFF_TILT);
  st.pendingColor = !!on;
  if (Math.abs(st.angle - st.target) < 1e-6) {
    _recolor(THREE, st.tip && st.tip.geometry, on ? LV_GREEN : LV_RED);
    st.colorShown = !!on; st.pendingColor = null;
  }
}

export function paintLeverBar(THREE, block, hex) {
  const st = block && block.userData && block.userData.lv;
  if (!st || !st.bar || !hex) return false;
  const g = st.bar.geometry;
  const part = g.getAttribute('partMask');
  const mask = g.getAttribute('barMask'), c = g.getAttribute('color');
  if ((!part && !mask) || !c) return false;
  const shade = g.getAttribute('shadeFactor');
  const col = new THREE.Color(hex);
  let touched = false;
  for (let i = 0; i < c.count; i++) {
    // Allowlist BAB 301: partMask 1 = batang tuas saja.
    const boleh = part ? (part.getX(i) === 1) : (mask.getX(i) >= 0.5);
    if (!boleh) continue;
    const s = shade ? shade.getX(i) : 1;
    c.setXYZ(i, Math.min(1, col.r*s), Math.min(1, col.g*s), Math.min(1, col.b*s));
    touched = true;
  }
  if (touched) c.needsUpdate = true;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  mats.forEach(m => { if (m) { m.userData = m.userData || {}; m.userData.paintColor = hex; } });
  return touched;
}

function _nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

export function stepLever(block) {
  const st = block && block.userData && block.userData.lv;
  if (!st) return;
  const g = st.group;
  if (!g) return;
  if (!st.tw || st.tw.to !== st.target) {
    if (Math.abs(st.angle - st.target) < 1e-6) { st.angle = st.target; st.tw = null; g.rotation.z = st.angle; return; }
    st.tw = { from: st.angle, to: st.target, t0: _nowMs() };
  }
  const k = Math.min(1, (_nowMs() - st.tw.t0) / LV_ANIM_MS);
  const e = k < 0.5 ? 4*k*k*k : 1 - Math.pow(-2*k + 2, 3) / 2;
  st.angle = st.tw.from + (st.tw.to - st.tw.from) * e;
  if (k >= 0.5 && st.pendingColor !== null && st.pendingColor !== undefined) {
    _recolor(THREE_REF, st.tip && st.tip.geometry, st.pendingColor ? LV_GREEN : LV_RED);
    st.colorShown = st.pendingColor; st.pendingColor = null;
  }
  if (k >= 1) { st.angle = st.tw.to; st.tw = null; }
  g.rotation.z = st.angle;
}

let THREE_REF = null;
