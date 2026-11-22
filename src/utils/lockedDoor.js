// ══════════════════════════════════════════════════════════════════════════
// bab 245: LOCKED DOOR — NSI LEVEL 3 #1 (perintah pemilik 2026-11-21)
// ══════════════════════════════════════════════════════════════════════════
// Identitas: "Locked Door" (BAB 245.2 kontrak). DIMENSI = PERSIS Door L2:
// 5.5 x 7 x 0.5 studs = bbox 2.75 x 3.5 x 0.25 block (terukur: 2.750/3.500/0.250).
// Yang beda dari Door L2: HANYA desain + nama (pemilik, verbatim).
//
// DESAIN (6 foto referensi + vision Gemini + brainstorm Claude sesi 727f574e):
//   • Bingkai bata hijau zaitun (lintel 2 course + 2 tiang 18 course),
//     TANPA ambang bawah, semua di dalam bbox.
//   • Daun logam biru muda; border hitam tipis kiri/kanan/atas (tanpa
//     cincin bawah); sisi tebal daun HITAM.
//   • Jendela: relung dangkal (lantai biru gelap) + 3 JERUJI abu-abu.
//   • Pelat kunci abu kanan-tengah + lubang kunci (lingkaran+slot).
//   • Paku keling 15: 5 atas + 5 kiri + 5 kanan, bawah kosong.
//   • Sisi belakang = cermin depan (pelat tetap di kanan).
//
// ARSITEKTUR TRI (anggaran Claude r8, total ≤1000):
//   bingkai ≤520 (quad per-bata di muka ±z + 6 set quad tepi + inti mortar)
//   daun ≤100 (quad strip, bukan box) · jeruji 48 (satu set z=0, tanpa tutup)
//   paku 240 · pelat 24 · lubang 16 · slot 4 → total ±880.
//
// WINDING: setiap quad dibuat lewat _ldQN(...,expectedNormal) yang
// memeriksa cross-product dan membalik bila perlu → 0 gagal terukur.
// JANGAN pakai _fixWindingByVolume (heuristik pusat bbox global salah untuk
// silinder jeruji yang digeser; terbukti 0 piksel jeruji di render depan).
// ══════════════════════════════════════════════════════════════════════════

export const NSI_LDR_SLUG = 'locked_door';
export const NSI_LDR_NAME = 'Locked Door';
export const NSI_LDR_SIZE = [2.75, 3.5, 0.25];
// FASE 2 (perintah pemilik 2026-11-22): klik buka/tutup SAMA PERSIS Door L2.
// Engsel = tepi KIRI daun (x lokal −1,020 = DX0), ayun KELUAR, sudut −90°
// (konvensi Door L2: offset z = −EX·sin(angle) → angle negatif = +z = keluar).
export const LDR_HINGE_X = -1.020;
export const LDR_OPEN_ANGLE = -Math.PI / 2;

// ── palet ──
const LDR_BLUE   = '#5aa5c8';
const LDR_BLUE_D = '#4f95b8';
const LDR_BLACK  = '#101010';
const LDR_BRICK1 = '#7fb35c';
const LDR_BRICK2 = '#6fa34e';
const LDR_BRICK3 = '#8bbe68';
const LDR_BRICK4 = '#669848';
const LDR_MORTAR = '#a8be90';
const LDR_METAL  = '#9a9a9a';
const LDR_PLATE  = '#8f8f8f';
const LDR_HOLE   = '#0a0a0a';

// ── bbox & komponen (block, origin pusat) ──
const LDR_EX = 1.375;
const LDR_EY = 1.75;
const LDR_EZ = 0.125;
const LDR_FW = 0.35;                   // lebar tiang bingkai
const LDR_FH = 0.35;                   // tinggi lintel
const LDR_DX0 = -LDR_EX + LDR_FW + 0.005;   // -1.020 (daun)
const LDR_DX1 =  LDR_EX - LDR_FW - 0.005;   // +1.020
const LDR_DY0 = -LDR_EY;
const LDR_DY1 =  LDR_EY - LDR_FH;      // 1.40
const LDR_DZ0 = -0.075;
const LDR_DZ1 =  0.075;
const LDR_EDGE = 0.03;                 // lebar border hitam
const LDR_CH   = 0.175;                // tinggi course bata
const LDR_GAP  = 0.02;                 // celah nat
// koordinat jendela
const LDR_WX0 = -0.3875, LDR_WX1 = 0.3875;
const LDR_WY0 = -0.165,  LDR_WY1 = 0.785;

const BR = [LDR_BRICK1, LDR_BRICK2, LDR_BRICK3, LDR_BRICK4];

// ══════════════════════════════════════════════════════════════════════════
// PRIMITIF
// ══════════════════════════════════════════════════════════════════════════

/** Quad dengan normal DIPAKSA menghadap `n` (diperiksa cross-product). */
function _ldQN(faces, cols, scales, pts, n, hex, shade) {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
  faces.push(dot >= 0 ? pts : [pts[0], pts[3], pts[2], pts[1]]);
  cols.push(hex);
  scales.push(shade == null ? 1.0 : shade);
}

/** Kotak 6 muka (dipakai pelat kunci & inti mortar). autoFix via _ldQN. */
function _ldBox6(faces, cols, scales, x0, x1, y0, y1, z0, z1, hex, shade) {
  if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
  const P = (x, y, z) => [x, y, z];
  _ldQN(faces, cols, scales, [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], [0,0,1], hex, shade);
  _ldQN(faces, cols, scales, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y1,z0), P(x0,y1,z0)], [0,0,-1], hex, shade);
  _ldQN(faces, cols, scales, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], [0,-1,0], hex, shade);
  _ldQN(faces, cols, scales, [P(x0,y1,z0), P(x1,y1,z0), P(x1,y1,z1), P(x0,y1,z1)], [0,1,0], hex, shade);
  _ldQN(faces, cols, scales, [P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], [-1,0,0], hex, shade);
  _ldQN(faces, cols, scales, [P(x1,y0,z0), P(x1,y0,z1), P(x1,y1,z1), P(x1,y1,z0)], [1,0,0], hex, shade);
}

/** Disc paku keling (8-gon fan) menghadap ±Z. */
function _ldRivet(faces, cols, scales, x, y, z, r, sgn) {
  const SEG = 8;
  for (let k = 0; k < SEG; k++) {
    const a0 = (k / SEG) * Math.PI * 2, a1 = ((k + 1) / SEG) * Math.PI * 2;
    const p0 = [x + r * Math.cos(a0), y + r * Math.sin(a0), z];
    const p1 = [x + r * Math.cos(a1), y + r * Math.sin(a1), z];
    const c = [x, y, z];
    faces.push(sgn > 0 ? [c, p0, p1] : [c, p1, p0]);
    cols.push(LDR_METAL);
    scales.push(0.85 + 0.3 * (0.5 - (k / SEG)));
  }
}

/** Jeruji: silinder 8 sisi TANPA tutup ujung (ujung tertanam di relung).
 *  Satu set di z=0 → terlihat sama dari depan & belakang (48 tri total). */
function _ldBar(faces, cols, scales, x, y0, y1, r) {
  const SEG = 8;
  const SH = [0.75, 0.90, 1.05, 1.15, 1.00, 0.85, 0.80, 0.70];
  for (let k = 0; k < SEG; k++) {
    const a0 = (k / SEG) * Math.PI * 2, a1 = ((k + 1) / SEG) * Math.PI * 2;
    const nx = Math.cos((a0 + a1) / 2), nz = Math.sin((a0 + a1) / 2);
    const p0 = [x + r * Math.cos(a0), y0, r * Math.sin(a0)];
    const p1 = [x + r * Math.cos(a1), y0, r * Math.sin(a1)];
    const p2 = [x + r * Math.cos(a1), y1, r * Math.sin(a1)];
    const p3 = [x + r * Math.cos(a0), y1, r * Math.sin(a0)];
    _ldQN(faces, cols, scales, [p0, p1, p2, p3], [nx, 0, nz], LDR_METAL, SH[k % SEG]);
  }
}

// ══════════════════════════════════════════════════════════════════════════
// BINGKAI BATA — quad per-bata (muka ±z) + 6 set quad tepi + 3 inti mortar
// ══════════════════════════════════════════════════════════════════════════
function _ldFrame(faces, cols, scales) {
  const EZ = LDR_EZ;
  // ── inti mortar: 3 box inset 0.004 (terlihat di celah nat) ──
  const INS = 0.004;
  _ldBox6(faces, cols, scales, -LDR_EX + INS, LDR_EX - INS, LDR_DY1 + INS, LDR_EY - INS, -EZ + INS, EZ - INS, LDR_MORTAR, 1.0);
  _ldBox6(faces, cols, scales, -LDR_EX + INS, LDR_DX0 - INS, -LDR_EY + INS, LDR_DY1 + INS, -EZ + INS, EZ - INS, LDR_MORTAR, 1.0);
  _ldBox6(faces, cols, scales, LDR_DX1 + INS, LDR_EX - INS, -LDR_EY + INS, LDR_DY1 + INS, -EZ + INS, EZ - INS, LDR_MORTAR, 1.0);

  // indeks palet deterministik; offset +1 supaya setengah bata kiri-atas
  // lintel = BR[2] (#8BBE68) sesuai target piksel Claude r8 (139,190,104).
  const brickCol = (j, i) => BR[(j + i + 1) % 4];
  // quad bata di muka ±z: pitch 0.5 (bata 0.48 + nat 0.02), baris ganjil offset 0.25
  const brickFace = (side, x0, x1, y0, y1, j, i) => {
    const z = side * EZ, n = [0, 0, side];
    _ldQN(faces, cols, scales,
      [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], n, brickCol(j, i), side > 0 ? 1.0 : 0.92);
  };
  for (const side of [1, -1]) {
    // ── LINTEL: 2 course ──
    // Pola (Claude r8 target piksel): baris ATAS mulai SETENGAH bata 0.25,
    // baris kedua mulai bata penuh. Pitch 0.5 persis (bata 0.48 + nat 0.02).
    for (let j = 0; j < 2; j++) {
      const y0 = LDR_DY1 + j * LDR_CH + LDR_GAP / 2;
      const y1 = LDR_DY1 + (j + 1) * LDR_CH - LDR_GAP / 2;
      const half = (j % 2 === 1);   // baris ATAS (j=1) mulai setengah bata 0.25
      let x = -LDR_EX, i = 0;
      if (half) {
        brickFace(side, -LDR_EX, -LDR_EX + 0.25 - LDR_GAP / 2, y0, y1, j, i++);
        x = -LDR_EX + 0.25;
      }
      while (x < LDR_EX - 0.001) {
        const bx0 = x + (x <= -LDR_EX + 1e-6 ? 0 : LDR_GAP / 2);
        const bx1 = Math.min(x + 0.5 - LDR_GAP / 2, LDR_EX);
        if (bx1 - bx0 > 0.01) brickFace(side, bx0, bx1, y0, y1, j, i++);
        x += 0.5;
      }
    }
    // ── TIANG: 18 course ──
    for (let j = 0; j < 18; j++) {
      const y0 = LDR_DY0 + j * LDR_CH + (j === 0 ? 0 : LDR_GAP / 2);
      const y1 = LDR_DY0 + (j + 1) * LDR_CH - LDR_GAP / 2;
      if (j % 2 === 0) {
        brickFace(side, -LDR_EX, LDR_DX0, y0, y1, j, 0);
        brickFace(side, LDR_DX1, LDR_EX, y0, y1, j, 1);
      } else {
        const m0 = (-LDR_EX + LDR_DX0) / 2, m1 = (LDR_DX1 + LDR_EX) / 2;
        brickFace(side, -LDR_EX, m0 - LDR_GAP / 2, y0, y1, j, 0);
        brickFace(side, m0 + LDR_GAP / 2, LDR_DX0, y0, y1, j, 1);
        brickFace(side, LDR_DX1, m1 - LDR_GAP / 2, y0, y1, j, 2);
        brickFace(side, m1 + LDR_GAP / 2, LDR_EX, y0, y1, j, 3);
      }
    }
  }

  // ── QUAD TEPI (bukan ±z): sisi luar, reveal dalam, atas lintel, bawah lintel
  const edgeQuad = (pts, n, j, i, shade) => _ldQN(faces, cols, scales, pts, n, brickCol(j, i), shade);
  // sisi luar kiri/kanan (x = ±EX): 20 course = 18 tiang + 2 lintel
  // (Claude r9: sebelumnya hanya 18 → ujung lintel tampak mortar pucat
  //  di render samping/45°). 2 quad tambahan per sisi = +8 tri.
  for (let j = 0; j < 20; j++) {
    const y0 = LDR_DY0 + j * LDR_CH + (j === 0 ? 0 : LDR_GAP / 2);
    const y1 = LDR_DY0 + (j + 1) * LDR_CH - LDR_GAP / 2;
    edgeQuad([[-LDR_EX, y0, -EZ], [-LDR_EX, y0, EZ], [-LDR_EX, y1, EZ], [-LDR_EX, y1, -EZ]], [-1, 0, 0], j, 5, 0.86);
    edgeQuad([[LDR_EX, y0, -EZ], [LDR_EX, y0, EZ], [LDR_EX, y1, EZ], [LDR_EX, y1, -EZ]], [1, 0, 0], j, 7, 0.86);
  }
  // reveal dalam tiang (menghadap bukaan) — 18 course (tinggi tiang saja)
  for (let j = 0; j < 18; j++) {
    const y0 = LDR_DY0 + j * LDR_CH + (j === 0 ? 0 : LDR_GAP / 2);
    const y1 = LDR_DY0 + (j + 1) * LDR_CH - LDR_GAP / 2;
    edgeQuad([[LDR_DX0, y0, -EZ], [LDR_DX0, y0, EZ], [LDR_DX0, y1, EZ], [LDR_DX0, y1, -EZ]], [1, 0, 0], j, 2, 0.78);
    edgeQuad([[LDR_DX1, y0, -EZ], [LDR_DX1, y0, EZ], [LDR_DX1, y1, EZ], [LDR_DX1, y1, -EZ]], [-1, 0, 0], j, 3, 0.78);
  }
  // atas lintel (y = +EY, normal +y): 6 bata
  for (let i = 0; i < 6; i++) {
    const x0 = -LDR_EX + i * (2 * LDR_EX / 6) + LDR_GAP / 2;
    const x1 = -LDR_EX + (i + 1) * (2 * LDR_EX / 6) - LDR_GAP / 2;
    edgeQuad([[x0, LDR_EY, -EZ], [x1, LDR_EY, -EZ], [x1, LDR_EY, EZ], [x0, LDR_EY, EZ]], [0, 1, 0], 3, i, 1.12);
  }
  // bawah lintel (y = DY1, normal −y): 4 bata — TERLIHAT saat pintu terbuka
  for (let i = 0; i < 4; i++) {
    const x0 = -LDR_EX + i * (2 * LDR_EX / 4) + LDR_GAP / 2;
    const x1 = -LDR_EX + (i + 1) * (2 * LDR_EX / 4) - LDR_GAP / 2;
    edgeQuad([[x0, LDR_DY1, -EZ], [x1, LDR_DY1, -EZ], [x1, LDR_DY1, EZ], [x0, LDR_DY1, EZ]], [0, -1, 0], 1, i, 0.84);
  }
}

// ══════════════════════════════════════════════════════════════════════════
// DAUN — quad strip (bukan box), dua sisi
// ══════════════════════════════════════════════════════════════════════════
function _ldSide(faces, cols, scales, s) {
  const zf = s * LDR_DZ1, zb = s * LDR_DZ0;
  const bW = LDR_EDGE, bD = 0.004;
  const zBlue = zf - s * bD;
  const nF = [0, 0, s];
  const edgeShade = 0.95;

  // ── border hitam: kiri / kanan / atas (quad) ──
  _ldQN(faces, cols, scales,
    [[LDR_DX0, LDR_DY0, zf], [LDR_DX0 + bW, LDR_DY0, zf], [LDR_DX0 + bW, LDR_DY1, zf], [LDR_DX0, LDR_DY1, zf]], nF, LDR_BLACK, edgeShade);
  _ldQN(faces, cols, scales,
    [[LDR_DX1 - bW, LDR_DY0, zf], [LDR_DX1, LDR_DY0, zf], [LDR_DX1, LDR_DY1, zf], [LDR_DX1 - bW, LDR_DY1, zf]], nF, LDR_BLACK, edgeShade);
  _ldQN(faces, cols, scales,
    [[LDR_DX0, LDR_DY1 - bW, zf], [LDR_DX1, LDR_DY1 - bW, zf], [LDR_DX1, LDR_DY1, zf], [LDR_DX0, LDR_DY1, zf]], nF, LDR_BLACK, edgeShade);

  // ── panel biru: 4 quad mengelilingi jendela ──
  const pShade = s > 0 ? 1.04 : 0.97;
  const panel = (x0, x1, y0, y1) => _ldQN(faces, cols, scales,
    [[x0, y0, zBlue], [x1, y0, zBlue], [x1, y1, zBlue], [x0, y1, zBlue]], nF, LDR_BLUE, pShade);
  panel(LDR_DX0 + bW, LDR_DX1 - bW, LDR_DY0, LDR_WY0);
  panel(LDR_DX0 + bW, LDR_DX1 - bW, LDR_WY1, LDR_DY1 - bW);
  panel(LDR_DX0 + bW, LDR_WX0, LDR_WY0, LDR_WY1);
  panel(LDR_WX1, LDR_DX1 - bW, LDR_WY0, LDR_WY1);

  // ── relung jendela: 4 dinding + lantai (quad, warna biru gelap) ──
  const zRec = s * 0.02;
  const dShade = 0.9 * (s > 0 ? 1 : 0.95);
  _ldQN(faces, cols, scales, [[LDR_WX0, LDR_WY0, zRec], [LDR_WX0, LDR_WY1, zRec], [LDR_WX0, LDR_WY1, zBlue], [LDR_WX0, LDR_WY0, zBlue]], [1, 0, 0], LDR_BLUE_D, dShade);
  _ldQN(faces, cols, scales, [[LDR_WX1, LDR_WY0, zRec], [LDR_WX1, LDR_WY1, zRec], [LDR_WX1, LDR_WY1, zBlue], [LDR_WX1, LDR_WY0, zBlue]], [-1, 0, 0], LDR_BLUE_D, dShade);
  _ldQN(faces, cols, scales, [[LDR_WX0, LDR_WY1, zRec], [LDR_WX1, LDR_WY1, zRec], [LDR_WX1, LDR_WY1, zBlue], [LDR_WX0, LDR_WY1, zBlue]], [0, -1, 0], LDR_BLUE_D, dShade);
  _ldQN(faces, cols, scales, [[LDR_WX0, LDR_WY0, zRec], [LDR_WX1, LDR_WY0, zRec], [LDR_WX1, LDR_WY0, zBlue], [LDR_WX0, LDR_WY0, zBlue]], [0, 1, 0], LDR_BLUE_D, dShade);
  // lantai relung (latar jendela)
  _ldQN(faces, cols, scales, [[LDR_WX0, LDR_WY0, zRec], [LDR_WX1, LDR_WY0, zRec], [LDR_WX1, LDR_WY1, zRec], [LDR_WX0, LDR_WY1, zRec]], [0, 0, s], LDR_BLUE_D, dShade);

  // ── sisi tebal daun: HITAM (kiri/kanan/atas/bawah) ──
  const z0 = LDR_DZ0, z1 = LDR_DZ1;
  _ldQN(faces, cols, scales, [[LDR_DX0, LDR_DY0, z0], [LDR_DX0, LDR_DY0, z1], [LDR_DX0, LDR_DY1, z1], [LDR_DX0, LDR_DY1, z0]], [-1, 0, 0], LDR_BLACK, 1.0);
  _ldQN(faces, cols, scales, [[LDR_DX1, LDR_DY0, z0], [LDR_DX1, LDR_DY0, z1], [LDR_DX1, LDR_DY1, z1], [LDR_DX1, LDR_DY1, z0]], [1, 0, 0], LDR_BLACK, 1.0);
  _ldQN(faces, cols, scales, [[LDR_DX0, LDR_DY0, z0], [LDR_DX1, LDR_DY0, z0], [LDR_DX1, LDR_DY0, z1], [LDR_DX0, LDR_DY0, z1]], [0, -1, 0], LDR_BLACK, 0.95);
  _ldQN(faces, cols, scales, [[LDR_DX0, LDR_DY1, z0], [LDR_DX1, LDR_DY1, z0], [LDR_DX1, LDR_DY1, z1], [LDR_DX0, LDR_DY1, z1]], [0, 1, 0], LDR_BLACK, 1.0);

  // ── pelat kunci + lubang kunci ──
  const PX = 0.49, PY = -0.55;
  _ldBox6(faces, cols, scales, PX - 0.15, PX + 0.15, PY - 0.1875, PY + 0.1875,
    s * LDR_DZ1, s * 0.095, LDR_PLATE, 1.0);
  const zHole = s * 0.099, SEG = 8, rH = 0.0675, cy = PY + 0.04;
  for (let k = 0; k < SEG; k++) {
    const a0 = (k / SEG) * Math.PI * 2, a1 = ((k + 1) / SEG) * Math.PI * 2;
    const p0 = [PX + rH * Math.cos(a0), cy + rH * Math.sin(a0), zHole];
    const p1 = [PX + rH * Math.cos(a1), cy + rH * Math.sin(a1), zHole];
    const c = [PX, cy, zHole];
    faces.push(s > 0 ? [c, p0, p1] : [c, p1, p0]);
    cols.push(LDR_HOLE); scales.push(1.0);
  }
  // slot lubang kunci = quad (2 tri, bukan box)
  _ldQN(faces, cols, scales,
    [[PX - 0.035, cy - 0.15, zHole], [PX + 0.035, cy - 0.15, zHole], [PX + 0.035, cy, zHole], [PX - 0.035, cy, zHole]],
    [0, 0, s], LDR_HOLE, 1.0);

  // ── paku keling 15 ──
  const zR = s * 0.079;
  for (const x of [-0.84, -0.42, 0, 0.42, 0.84]) _ldRivet(faces, cols, scales, x, 1.215, zR, 0.075, s);
  for (const y of [0.715, 0.215, -0.285, -0.785, -1.285]) {
    _ldRivet(faces, cols, scales, -0.84, y, zR, 0.075, s);
    _ldRivet(faces, cols, scales,  0.84, y, zR, 0.075, s);
  }
}

// ══════════════════════════════════════════════════════════════════════════
// RAKITAN
// ══════════════════════════════════════════════════════════════════════════
/** part: undefined/'full' (app) · 'frame' · 'leaf' (debug engsel FASE 2). */
export function makeLockedDoorGeometry(THREE, part) {
  const faces = [], cols = [], scales = [];
  const wantFrame = !part || part === 'full' || part === 'frame';
  const wantLeaf = !part || part === 'full' || part === 'leaf';
  if (wantFrame) _ldFrame(faces, cols, scales);
  if (wantLeaf) {
    _ldSide(faces, cols, scales, +1);
    _ldSide(faces, cols, scales, -1);
    // jeruji: SATU set di z=0 (terlihat sama dari depan & belakang)
    for (const x of [-0.25, 0, 0.25]) _ldBar(faces, cols, scales, x, LDR_WY0, LDR_WY1, 0.06);
  }
  const g = _buildFacesLocal(THREE, faces);
  _ldPaint(THREE, g, faces, cols, scales);
  return g;
}

/** Warna per-muka (vertex color; pola _pkPaintMulti). */
function _ldPaint(THREE, g, faces, cols, scales) {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  let vi = 0;
  for (let f = 0; f < faces.length; f++) {
    const c = new THREE.Color(cols[f]);
    const sc = scales[f] != null ? scales[f] : 1.0;
    const vCnt = faces[f].length === 4 ? 6 : 3;
    for (let k = 0; k < vCnt; k++) {
      col[vi * 3] = Math.min(1, c.r * sc);
      col[vi * 3 + 1] = Math.min(1, c.g * sc);
      col[vi * 3 + 2] = Math.min(1, c.b * sc);
      vi++;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Triangulasi muka → BufferGeometry (non-indexed; 1 quad = 2 tri). */
function _buildFacesLocal(THREE, faces) {
  const pos = [];
  for (const f of faces) {
    if (f.length === 4) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
    else pos.push(...f[0], ...f[1], ...f[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

// ══════════════════════════════════════════════════════════════════════════
// FASE 2 — MEKANIK BUKA/TUTUP (perintah pemilik 2026-11-22)
// Bingkai DIAM (mesh block), daun = ANAK mesh berengsel di kiri.
// Pola sama dengan plane-teks Sign (anak mesh) + engsel Door L2 (pivot tepi).
// ══════════════════════════════════════════════════════════════════════════

/** Pasang/bangun ulang daun berengsel pada block (bingkai).
 *  Dipakai saat: place, clone, mirror, ghost, restore/undo.
 *  ✅ aman dipanggil berulang: anak lama dibuang dulu (anti tumpuk). */
export function attachLockedLeaf(THREE, block, angle) {
  if (!block || !block.userData) return null;
  const a = (typeof angle === 'number' && isFinite(angle)) ? angle : 0;
  // buang anak daun lama (hasil clone/mirror/restore sebelumnya)
  const stale = [];
  block.children.forEach((c) => { if (c.userData && c.userData.isLockedLeaf) stale.push(c); });
  stale.forEach((c) => {
    block.remove(c);
    try { c.geometry.dispose(); } catch (e) {}
  });
  const g = makeLockedDoorGeometry(THREE, 'leaf');
  // geser geometri supaya ORIGIN = engsel (x = LDR_HINGE_X) → rotasi benar
  g.translate(-LDR_HINGE_X, 0, 0);
  const mesh = new THREE.Mesh(g, block.material);
  mesh.userData.isLockedLeaf = true;
  mesh.position.set(LDR_HINGE_X, 0, 0);
  mesh.rotation.y = a;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  block.add(mesh);
  block.userData.isLockedDoor = true;
  block.userData.ld = { angle: a, target: a };
  return mesh;
}

/** Ambil anak daun (null kalau belum ada). */
export function getLockedLeaf(block) {
  if (!block) return null;
  for (let i = 0; i < block.children.length; i++) {
    const c = block.children[i];
    if (c.userData && c.userData.isLockedLeaf) return c;
  }
  return null;
}

/** Animasi halus (12%/frame, snap saat dekat) — dipanggil render loop.
 *  Meniru PERSIS ritme Door L2 tanpa menyentuh kode Door. */
export function stepLockedLeaf(block, target) {
  const leaf = getLockedLeaf(block);
  if (!leaf || !block.userData.ld) return;
  const st = block.userData.ld;
  if (typeof target === 'number') st.target = target;
  const diff = st.target - st.angle;
  if (Math.abs(diff) >= 1e-4) st.angle += diff * 0.12;
  else st.angle = st.target;
  leaf.rotation.y = st.angle;
}
