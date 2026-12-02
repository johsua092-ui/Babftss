// ══════════════════════════════════════════════════════════════════════════
// nsiSwitch.js — NSI LEVEL 3 #40 "SWITCH" (FASE 1 = MODEL; bab 243/248/253)
// ══════════════════════════════════════════════════════════════════════════
// BATAS DIMENSI DARI DATABASE PEMILIK (BAB 248, nomor urut 40) — INI PLAFON
// MAKSIMUM, BUKAN UKURAN PASTI: tinggi ≤1.1 studs · kiri-kanan ≤1.3 studs ·
// depan-belakang ≤2.3 studs → envelope block X 0.65 × Y 0.55 × Z 1.15.
//
// ── BAB 253 (28 Nov 2026) — GEOMETRI DIUKUR ULANG DARI 2 FOTO PEMILIK ────
// Konsultasi Claude (chat 2763f89d-09b0-4ac9-8886-a7e22edd0a07, port 9455):
// ronde 2 skor 6/10 — mekanik tuas 9/10, siluet 4/10. Tuduhan utama
// TERBUKTI dari kode + piksel foto:
//   (1) kubah dulu diekstrusi sepanjang X (profil busur di Z-Y) → dari depan
//       tampak PERSEGI. Foto menampakkan busur SEBIDANG dengan sapuan tuas
//       → busur WAJIB di bidang X-Y, diekstrusi sepanjang Z. [klaim Claude ✓]
//   (2) Fit lingkaran siluet atas kubah (3 jendela kolom, foto 2188px):
//       pusat (≈1100, ≈855), R ≈ 419–424px, R/(puncak−cy) = 0,99–1,00
//       → kubah = SETENGAH LINGKARAN PENUH (dugaan Claude ronde 2 "segmen
//         120°" MELESAT; piksel lebih kuat), dengan pusat terkubur
//         203px/419px ≈ 0,48R di bawah bibir kotak.
//   (3) Fit ujung tuas foto (jam 2): L·cos30° = 653px, w = 219px
//       → L = 0,28 blok, lebar bilah 2w = 0,16 (LEV_R 0,080 TETAP).
//   (4) Kotak foto 4,0–4,3 : 1 panjang:tinggi (model lama 2:1 = salah),
//       keseluruhan objek 2,0–2,3 : 1, chord kubah di bibir 0,42 panjang.
// Skala foto: 1752px ↔ 0,65 blok.
//
// ── ANATOMI (BAB 254 — dari 6 FOTO REFERENSI BARU 23 Nov, via pemilik) ───
// Pemilik upload sendiri 6 foto tambahan (Screenshot 2026-11-23 1803xx..1805xx)
// ke chat Claude 2763f89d… dan memerintahkan: "laksanakan seluruh perintahnya
// 100% semuanya tanpa ada yang terlewat satupun sama sekali". Perintah Claude
// (ronde pemilik) yang dikerjakan PENUH:
//   1. KOTAK = BINGKAI BERONGGA: bukaan besar di atas, dinding ≈1/6 lebar kotak
//      (bukan cekungan dangkal — koreksi atas saran Claude ronde 3 sendiri).
//   2. INDIKATOR = LANTAI BUKAAN: merah (MATI) / hijau (NYALA), terlihat
//      kiri-kanan kubah → SEMUA strip & tab di bibir DIHAPUS. (Perintah bab
//      252 "merah/hijau terlihat saat toggle" TETAP terpenuhi — justru inilah
//      bentuk aslinya di referensi: warna bertukar di lantai.)
//   3. KUBAH duduk DI lantai berwarna, lebar 60–70% bukaan
//      (terverifikasi angka: 0.31/0.434 = 71% di X; 0.15/0.25 = 60% di Z ✓).
//   4. TUAS = BALOK TEBAL (bukan pelat 0.06): lebar sepanjang sumbu pendek
//      kotak = tebal kubah (sisi rata dgn kubah, nempel rapat 3mm anti-koplanar);
//      terpusat Z bersama kubah (poros z = 0).
//   5. Bukaan cukup dalam: dinding 0.075 menutupi bagian kubah/bilah di bawah
//      bibir dari sudut rendah ✓ (pangkal tersembunyi tetap berlaku).
// Struktur: 1. KOTAK bingkai navy statis · 2. LANTAI merah/hijau (satu-satunya
// yang bertukar warna) · 3. KUBAH krem statis · 4. BILAH krem berputar sumbu Z.
//
// ── INDIKATOR MERAH/HIJAU — BAB 254: LANTAI BUKAAN ───────────────────────
// Terungkap dari 6 foto referensi 23 Nov (upload pemilik): warna merah/hijau
// MEMANG bagian asli design — sebagai lantai bukaan, bukan pita/tab di bibir
// (pita & tab versi bab 252/253 DIHAPUS). Perintah bab 252 ("merah bisa
// berubah jadi hijau ... kelihatan saat klik on/off") tetap terpenuhi:
// inilah bentuk aslinya.
//
// ⚠️ WINDING: material vertex-color app = MeshBasicMaterial default FrontSide.
// Profil salah arah = sisi ter-cull = "keropos" (bug 2026-11-25 pagi). Semua
// quad lewat _qN/_tN yang MEMAKSA normal menghadap `n` dan membalik urutan
// titik kalau perlu.
// ══════════════════════════════════════════════════════════════════════════

export const NSI_SW_SLUG = 'switch';
export const NSI_SW_NAME = 'Switch';
// ENVELOPE (plafon) untuk NSI_SIZES = [X, Y, Z] (block) = maks 1.3 × 1.1 × 2.3
// studs. BUKAN ukuran pasti — geometri nyata (SW_BBOX) lebih kecil: pipih,
// sesuai foto pemilik (bab 253).
// bab 291: pemilik meminta Switch diperbesar dengan faktor tambahan 0.5
// (ukuran ×1.5). SEMUA geometri & konstanta posisi diskalakan SERAGAM agar
// proporsi utuh; backup: nsiSwitch.js.bak-bab291-preN.
export const SW_SCALE = 1.75;   // bab 293: diturunkan dari 2.0 (permintaan pemilik)
export const NSI_SW_SIZE = [0.65 * SW_SCALE, 0.55 * SW_SCALE, 1.15 * SW_SCALE];

export const SW_RED = '#FF0000';
export const SW_GREEN = '#00FF00';

// ── palet ──
const SW_FRAME = '#0C1620';
const SW_LEVER = '#E8E4C8';   // kubah & bilah SATU warna (foto), beda hanya shading

// ── kotak BINGKAI BERONGGA (bab 254; dinding ≈1/6 lebar kotak) ──────────
const EX = 0.325;        // setengah panjang X — plafon X DIPAKAI PENUH (0.65)
const BOX_H = 0.16;      // tinggi kotak (rasio 4.06:1 ✓ foto) — KEMBALI ke
                         // ACC pemilik (r16: 0.155 membuat kotak gepeng)
const EZ = 0.175;        // setengah tebal Z (0.35 total) — KEMBALI ke ukuran
                         // semula (r20, permintaan pemilik 28 Nov setelah
                         // melihat r19 0.575 terlalu beda). Konvensi terkunci:
                         // 1 blok = 2 studs; plafon DB #40 tetap 0.65×0.55×1.15.
const LIP = 0.01;        // y bibir atas dinding (sebelum shift pemusatan)
const WALL_X = 0.108;    // dinding kiri/kanan = 1/6 × 0.65 (perintah Claude)
const WALL_Z = 0.05;     // dinding depan/belakang → bukaan z ±0.125
const POCKET_X = EX - WALL_X;   // ±0.217 setengah lebar bukaan
const POCKET_Z = EZ - WALL_Z;   // ±0.125 setengah dalam bukaan

// ── kubah (fit lingkaran foto bab 253; DUDUK di lantai bukaan bab 254) ──
const DOME_R = 0.154;    // 2R = 0.308 (foto: 838px/1752px = 0.478×0.65 = 0.3108;
                         // −0.9%) — segaris dengan 6 rasio bab 254 r10
const DOME_CENTRE_Y = LIP - 0.0702; // kubah: kembali ke posisi TERVERIFIKASI
                         // FOTO (penguburan 0.48R = 203px/419R; apex-bibir
                         // 0.1233 foto vs 0.1215 render −1.5%) — tidak diutak-
                         // atik lagi.
const DOME_D0 = -0.075;  // ekstrusi Z belakang
const DOME_D1 = 0.075;   // ekstrusi Z depan → 0.15 = 60% bukaan Z ✓
const DOME_SEG = 28;   // ronde 6 Claude: facet kubah halus → segmen digandakan

// ── BILAH = BALOK 4 TITIK (versi utuh skor bentuk 8/10) ─────────────────
// Perintah Claude bab 254 ronde 7: "Kembalikan bilah ke balok 4 titik versi
// sebelumnya… klip busur membuat poligon KONKAF → triangulasi fan rusak →
// lembaran berlubang ('celah tembus'). Garis irisan bilah-kubah di referensi
// adalah LIPATAN ALAMI, jadi klip tidak diperlukan."
// Tebal Z PERSIS = tebal kubah (±0.075); koplanar via polygonOffset.
// Bukti build: SW_BUILD_ID ikut META render (anti tuduhan render file lama).
const LEV_R = 0.0725;    // setengah lebar bilah (0.145) — KOMPROMI Claude r11
                         // + penipisan r14 (−3.3%) atas keluhan "sedikit
                         // nabrak": korner bawah ujung bilah melayang di atas
                         // bibir; lebar total 0.145 ("gendut dikit" ✓)
const LEV_L = 0.28;      // poros → ujung ✓ foto (kembali dari 0.31: jarak ujung-tepi
                         // 6.5% ≈ foto 6.7%; tinggi ujung dicapai via poros naik)
const LEV_HUB_UP = 0.035; // poros bilah DI ATAS pusat kubah (r14c — perbaikan
                         // ACC+ "bilah menimpa batas hitam": seluruh bilah di
                         // luar bukaan melayang di atas bibir)
const LEV_T = 0.075;     // setengah tebal Z = PERSIS kubah (0.150 total)
const LEV_BACK = 0.03;   // ekor kecil di belakang poros (dalam kubah; batas
                         // bbox 0.5B+0.069 ≤ 0.085 → B ≤ 0.031, diambil 0.03)
const LEV_Z = 0;         // bidang putar = tengah kotak (sejajar kubah)
export const SW_BUILD_ID = 'bab293-skala-1p75';
// r20 (28 Nov): UKURAN dikembalikan persis semula (depth 0.35) atas perintah
// pemilik "kembalikan ke ukuran sebelumnya" setelah melihat r19; konvensi
// acuan 1 blok = 2 studs; plafon tetap persis DB #40 (1.3×1.1×2.3 studs).
// Yang DIPERTAHANKAN dari r19: panel indikator BAWAH (pengganti pelat r18
// tinggi-penuh yang tampak "tembus ke samping kanan-kiri").
// ── PANEL INDIKATOR BAWAH (r19 — 28 Nov, keluhan pemilik "tembus ke samping
// kanan-kiri, merah jadi hijau"): pelat r18 TINGGI-PENUH muka (0.08 lebar
// setinggi muka) tampak seperti warna menembus badan dari sudut miring —
// strip depan & belakang muncul di tepi berlawanan. DIGANTI panel pendek di
// BAWAH saja, persis mockup pemilik "area bawah switch".
const TANG_GAP = 0.0005;  // celah 0.5mm dari muka dinding (anti-koplanar)
// Cek keras bab 254: bagian bilah di BAWAH bibir (y < 0.01) hanya sampai
// |x| ≈ 0.199 < dinding bukaan 0.217 → tidak pernah menembus dinding kiri/
// kanan; ujung korner (±0.2825) selalu DI ATAS bibir (y 0.0707 saat 150°)
// → melayang di atas dinding seperti foto (ujung "nyaris menyentuh tepi kotak").
// Jangkauan sudut bilah hypot(L,R) = 0.2912 di sekitar poros.

export const SW_HAS_LEVER = true;

// Sudut bilah = rotasi Z (positif = ujung +X naik ke +Y).
// DARI 2 FOTO PEMILIK (vision + piksel, bab 251/253):
//   foto MATI : tuas JAM 10 → 150°     foto NYALA : tuas JAM 2 → 30°
//   sapuan 120° melewati puncak jam 12, searah jarum jam MATI → NYALA.
export const SW_OFF_TILT = 150 * Math.PI / 180;
export const SW_ON_TILT = 30 * Math.PI / 180;
export const SW_TILT = (SW_OFF_TILT - SW_ON_TILT) / 2;   // amplitudo sapuan 60°
// alias lama (dipakai uji / halaman ikon)
export const SW_OFF_ANGLE = SW_OFF_TILT;
export const SW_ON_ANGLE = SW_ON_TILT;

// ── PANEL INDIKATOR BAWAH (r19 AKTIF — dari MOCKUP pemilik "area bawah
// switch", terukur: panel = 68% lebar bingkai, tercenter; owner-override:
// "TAPI TIPIS"): panel datar MERAH/HIJAU pendek di BAWAH muka depan &
// belakang — menggantikan pelat r18 tinggi-penuh yang tampak "tembus ke
// samping". Berganti warna bersama lantai bukaan (satu mesh indikator).
const PANEL_HW = 0.22;    // setengah lebar panel (0.44 = 68% × 0.65 ✓ mockup)
const PANEL_H = 0.04;     // tinggi panel (TIPIS ✓ owner)
const PANEL_OUT = 0.001;  // menonjol 1mm dari muka depan & belakang

// ── pemusatan bbox (bab 249: pusat WAJIB [0,0,0]) ──
// y paling atas = ujung sudut bilah (SAMA di 150° dan 30°:
//   L·sin30° + R·cos30° di atas poros — bukti: kedua foto satu tinggi ujung).
const Y_TOP = DOME_CENTRE_Y + LEV_HUB_UP + LEV_L * Math.sin(SW_ON_TILT) + LEV_R * Math.cos(SW_ON_TILT);
const Y_BOT = LIP - BOX_H;
// pemusatan bbox (bab 249: pusat WAJIB [0,0,0]) — dasar bbox = Y_BOT
const Y_OFF = -(Y_TOP + Y_BOT) / 2;          // geser semua Y supaya bbox simetris
// poros bilah = pusat kubah (terkubur di bawah bibir) setelah shift
// Poros bilah 15mm di atas pusat kubah (LEV_HUB_UP, didefinisi di atas):
// seluruh bilah di luar bukaan melayang di atas bibir — nembus hilang.
const PIVOT_Y_LOCAL = DOME_CENTRE_Y + LEV_HUB_UP + Y_OFF;
export const SW_PIVOT_Y = PIVOT_Y_LOCAL * SW_SCALE;   // posisi anak bilah
export const SW_PIVOT_Z = LEV_Z * SW_SCALE;
// bbox nyata desain SETELAH skala 1.5 (tanpa efek aura)
export const SW_BBOX = [
  2 * EX * SW_SCALE,
  (Y_TOP - Y_BOT) * SW_SCALE,
  2 * (EZ + TANG_GAP + PANEL_OUT) * SW_SCALE,
];

// ── indikator = LANTAI BUKAAN (BAB 254, perintah pemilik via Claude) ─────
// Merah (MATI) / hijau (NYALA). Pelat tipis menutup lantai bukaan, sisip
// 5mm dari dinding (anti-koplanar) dan 1mm di atas muka badan bawah
// (anti-koplanar). Kaki kubah (−0.065) menancap 7mm ke dalam pelat (muka
// atas −0.058) → "duduk di lantai berwarna" persis 6 foto referensi.
const IND_Y0 = DOME_CENTRE_Y + 0.001;   // −0.064
const IND_Y1 = DOME_CENTRE_Y + 0.007;   // −0.058
const IND_X = POCKET_X - 0.005;         // ±0.212
const IND_Z = POCKET_Z - 0.005;         // ±0.120

// ══════════════════════════════════════════════════════════════════════════
// PRIMITIF — winding diperiksa per muka (pelajaran bab 239/246)
// ══════════════════════════════════════════════════════════════════════════

/** Quad dengan normal DIPAKSA menghadap `n`. */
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

/** Segitiga dengan normal DIPAKSA menghadap `n`. */
function _tN(faces, cols, scales, p0, p1, p2, n, hex, shade) {
  const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2];
  faces.push(dot >= 0 ? [p0, p1, p2] : [p0, p2, p1]);
  cols.push(hex);
  scales.push(shade == null ? 1.0 : shade);
}

/** Kotak 6 muka (normals eksplisit; z0/z1 dinormalisasi). */
function _box(faces, cols, scales, x0, x1, y0, y1, z0, z1, hex, shTop) {
  if (z0 > z1) { const t = z0; z0 = z1; z1 = t; }
  const P = (x, y, z) => [x, y, z];
  _qN(faces, cols, scales, [P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], [0,0,1], hex, shTop * 0.92);
  _qN(faces, cols, scales, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y1,z0), P(x0,y1,z0)], [0,0,-1], hex, shTop * 0.78);
  _qN(faces, cols, scales, [P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], [0,-1,0], hex, shTop * 0.55);
  _qN(faces, cols, scales, [P(x0,y1,z0), P(x1,y1,z0), P(x1,y1,z1), P(x0,y1,z1)], [0,1,0], hex, shTop);
  _qN(faces, cols, scales, [P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], [-1,0,0], hex, shTop * 0.72);
  _qN(faces, cols, scales, [P(x1,y0,z0), P(x1,y0,z1), P(x1,y1,z1), P(x1,y1,z0)], [1,0,0], hex, shTop * 0.86);
}

function _paint(THREE, g, faces, cols, scales) {
  const pos = g.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  // ATURAN PEMILIK (2026-11-29): saat switch DICAT, HANYA bilah (tuas balok
  // pegangan) + kubah setengah lingkaran putih yang berubah warna. Badan/kotak
  // (SW_FRAME) dan pelat indikator (merah/hijau) TIDAK boleh berubah.
  // Caranya: tandai vertex milik bagian SW_LEVER (kubah + bilah) lewat atribut
  // `leverMask`, plus simpan faktor shading per vertex supaya repaint tetap
  // mempertahankan gradasi 0.86–1.0 (bukan warna rata).
  const lever = new Float32Array(pos.count);
  const part = new Float32Array(pos.count);
  const shade = new Float32Array(pos.count);
  let vi = 0;
  for (let f = 0; f < faces.length; f++) {
    const c = new THREE.Color(cols[f]);
    const sc = scales[f] != null ? scales[f] : 1.0;
    const isLever = cols[f] === SW_LEVER ? 1 : 0;
    const vCnt = faces[f].length === 4 ? 6 : 3;
    for (let k = 0; k < vCnt; k++) {
      col[vi * 3] = Math.min(1, c.r * sc);
      col[vi * 3 + 1] = Math.min(1, c.g * sc);
      col[vi * 3 + 2] = Math.min(1, c.b * sc);
      lever[vi] = isLever;
      // BAB 301: 1 = bilah+kubah (boleh dicat), 2 = bingkai (immutable).
      part[vi] = isLever ? 1 : 2;
      shade[vi] = sc;
      vi++;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('leverMask', new THREE.BufferAttribute(lever, 1));
  g.setAttribute('partMask', new THREE.BufferAttribute(part, 1));
  g.setAttribute('shadeFactor', new THREE.BufferAttribute(shade, 1));
  return g;
}

function _build(THREE, faces) {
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
// BAGIAN 1 — KOTAK + KUBAH (keduanya STATIS) — bab 253
// ══════════════════════════════════════════════════════════════════════════

function _housingFaces(faces, cols, scales) {
  const yb = Y_BOT + Y_OFF, yt = LIP + Y_OFF, yf = DOME_CENTRE_Y + Y_OFF;
  // BINGKAI BERONGGA (bab 254): badan bawah + 4 dinding mengelilingi bukaan
  // besar di atas (dinding X 0.108 = 1/6 lebar; dinding Z 0.05)
  _box(faces, cols, scales, -EX, EX, yb, yf, -EZ, EZ, SW_FRAME, 1.0);          // badan bawah
  _box(faces, cols, scales, -EX, -POCKET_X, yf, yt, -EZ, EZ, SW_FRAME, 1.0);   // dinding kiri
  _box(faces, cols, scales, POCKET_X, EX, yf, yt, -EZ, EZ, SW_FRAME, 1.0);     // dinding kanan
  _box(faces, cols, scales, -POCKET_X, POCKET_X, yf, yt, POCKET_Z, EZ, SW_FRAME, 1.0);   // dinding depan
  _box(faces, cols, scales, -POCKET_X, POCKET_X, yf, yt, -EZ, -POCKET_Z, SW_FRAME, 1.0); // dinding belakang

  // KUBAH setengah silinder: busur di bidang X-Y (SEBIDANG sapuan bilah),
  // ekstrusi Z. Pusat di bawah bibir → kaki kubah terkubur di lantai slot.
  const arc = [];
  for (let i = 0; i <= DOME_SEG; i++) {
    const ph = Math.PI * (i / DOME_SEG);
    arc.push([DOME_R * Math.cos(ph), DOME_CENTRE_Y + DOME_R * Math.sin(ph)]); // [x, y]
  }
  for (let i = 0; i < DOME_SEG; i++) {
    const x0 = arc[i][0], y0 = arc[i][1], x1 = arc[i + 1][0], y1 = arc[i + 1][1];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2 - DOME_CENTRE_Y;
    const nl = Math.hypot(mx, my) || 1;
    const up = my / nl;                                  // 1 = atas, 0 = samping
    // shading halus 0.88..0.98 — kubah & bilah SATU warna (koreksi Claude r2)
    _qN(faces, cols, scales,
      [[x0, y0 + Y_OFF, DOME_D1], [x1, y1 + Y_OFF, DOME_D1],
       [x1, y1 + Y_OFF, DOME_D0], [x0, y0 + Y_OFF, DOME_D0]],
      [mx / nl, up, 0], SW_LEVER, 0.88 + 0.10 * up);
  }
  // tutup Z kubah = setengah cakram (fan dari pusat busur)
  for (let i = 0; i < DOME_SEG; i++) {
    _tN(faces, cols, scales,
      [0, DOME_CENTRE_Y + Y_OFF, DOME_D1],
      [arc[i][0], arc[i][1] + Y_OFF, DOME_D1],
      [arc[i + 1][0], arc[i + 1][1] + Y_OFF, DOME_D1],
      [0, 0, 1], SW_LEVER, 0.96);
    _tN(faces, cols, scales,
      [0, DOME_CENTRE_Y + Y_OFF, DOME_D0],
      [arc[i][0], arc[i][1] + Y_OFF, DOME_D0],
      [arc[i + 1][0], arc[i + 1][1] + Y_OFF, DOME_D0],
      [0, 0, -1], SW_LEVER, 0.86);
  }
}

/** Kotak + kubah (statis) — geometri mesh blok. */
export function makeSwitchHousingGeometry(THREE) {
  const faces = [], cols = [], scales = [];
  _housingFaces(faces, cols, scales);
  const g = _build(THREE, faces);
  _paint(THREE, g, faces, cols, scales);
  g.scale(SW_SCALE, SW_SCALE, SW_SCALE);
  return g;
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 2 — INDIKATOR (merah = MATI, hijau = NYALA) — bab 253
// ══════════════════════════════════════════════════════════════════════════

/** Indikator = LANTAI BUKAAN (BAB 254): pelat merah (MATI) / hijau (NYALA)
 *  menutupi lantai bukaan, terlihat kiri-kanan kubah — persis 6 foto
 *  referensi. Dipakai BERSAMA mesh runtime dan geometri gabungan. */
function _indicatorFaces(faces, cols, scales, hex) {
  const y0 = IND_Y0 + Y_OFF, y1 = IND_Y1 + Y_OFF;
  _box(faces, cols, scales, -IND_X, IND_X, y0, y1, -IND_Z, IND_Z, hex, 1.0);
  // PANEL INDIKATOR BAWAH (r19 — mockup pemilik "area bawah switch"): panel
  // pendek 0.44 × 0.04 di BAWAH muka depan & belakang kotak, menonjol 1mm
  // dari masing-masing muka (di luar z dinding → TIDAK PERNAH memotong
  // bilah/kubah; bbox Z simetris ✓). Menggantikan pelat r18 tinggi-penuh
  // yang tampak "tembus ke samping". Berganti merah/hijau bersama lantai
  // bukaan (satu mesh indikator).
  const pz0 = EZ + TANG_GAP, pz1 = EZ + TANG_GAP + PANEL_OUT;
  const py0 = Y_BOT + 0.002 + Y_OFF, py1 = py0 + PANEL_H;
  _box(faces, cols, scales, -PANEL_HW, PANEL_HW, py0, py1, pz0, pz1, hex, 1.0);
  _box(faces, cols, scales, -PANEL_HW, PANEL_HW, py0, py1, -pz1, -pz0, hex, 1.0);
}

/** which: 'red' | 'green'. */
export function makeSwitchIndicatorGeometry(THREE, which) {
  const faces = [], cols = [], scales = [];
  _indicatorFaces(faces, cols, scales, which === 'green' ? SW_GREEN : SW_RED);
  const g = _build(THREE, faces);
  _paint(THREE, g, faces, cols, scales);
  g.scale(SW_SCALE, SW_SCALE, SW_SCALE);
  return g;
}

// ══════════════════════════════════════════════════════════════════════════
// BAGIAN 3 — BILAH/DAYUNG (satu-satunya yang BERGERAK) — sumbu putar Z
// ══════════════════════════════════════════════════════════════════════════

/** Bilah = BALOK 4 TITIK (bab 254 ronde 7: klip konkaf dihapus — pemicu
 *  lembaran berlubang). Kontur CCW persegi panjang polos.
 *  Shading SAMA dengan rumus kubah (0.88+0.10·ny; cap 0.96/0.86) supaya muka
 *  bilah & kubah terbaca satu bidang (poin 2 Claude). */
/** Bilah = BALOK 4 TITIK (konveks → fan aman; perintah Claude ronde 7:
 *  kembalikan versi utuh, klip konkaf pemicu lembaran berlubang dihapus).
 *  Shading SAMA dengan rumus kubah (0.88+0.10·ny; cap 0.96/0.86) supaya muka
 *  bilah & kubah terbaca satu bidang (poin 2 Claude). */
function _paddleFaces(faces, cols, scales, a, dz, dy) {
  const ca = Math.cos(a), sa = Math.sin(a);
  const oy = dy || 0;
  const P = (x, y, z) => [x * ca - y * sa, x * sa + y * ca + oy, z + dz];
  const rn = (n) => [n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca, n[2]];

  const R = LEV_R, L = LEV_L, B = LEV_BACK;
  // ── KONTUR CCW (bidang XY): persegi panjang polos 4 titik ──
  const poly = [[L, -R], [L, R], [-B, R], [-B, -R]];

  const n = poly.length, t = LEV_T;
  let cx = 0, cy = 0;
  for (const q of poly) { cx += q[0]; cy += q[1]; }
  cx /= n; cy /= n;
  for (let i = 0; i < n; i++) {
    const p0 = poly[i], p1 = poly[(i + 1) % n];
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const dl = Math.hypot(dx, dy) || 1;
    const nx = dy / dl, ny = -dx / dl;              // normal luar (CCW)
    const sh = 0.88 + 0.10 * ny;                    // SAMA dengan rumus kubah
    _qN(faces, cols, scales,
      [P(p0[0], p0[1], t), P(p1[0], p1[1], t), P(p1[0], p1[1], -t), P(p0[0], p0[1], -t)],
      rn([nx, ny, 0]), SW_LEVER, sh);
    _tN(faces, cols, scales, P(cx, cy, t), P(p0[0], p0[1], t), P(p1[0], p1[1], t),
      rn([0, 0, 1]), SW_LEVER, 0.96);               // = cap kubah depan
    _tN(faces, cols, scales, P(cx, cy, -t), P(p0[0], p0[1], -t), P(p1[0], p1[1], -t),
      rn([0, 0, -1]), SW_LEVER, 0.86);              // = cap kubah belakang
  }
}

/** Bilah krem; origin = TITIK PUTAR (pusat kubah terkubur).
 *  Pasang sebagai anak mesh: `position.set(0, SW_PIVOT_Y, SW_PIVOT_Z)`,
 *  `rotation.z = SW_OFF_TILT / SW_ON_TILT`. */
export function makeSwitchPaddleGeometry(THREE) {
  const faces = [], cols = [], scales = [];
  _paddleFaces(faces, cols, scales, 0, 0);
  const g = _build(THREE, faces);
  _paint(THREE, g, faces, cols, scales);
  g.scale(SW_SCALE, SW_SCALE, SW_SCALE);
  return g;
}

/** Bilah yang sudah diputar, langsung dalam koordinat blok (untuk gabungan). */
function _barFaces(faces, cols, scales, angle) {
  _paddleFaces(faces, cols, scales, angle, LEV_Z, SW_PIVOT_Y);
}

// ══════════════════════════════════════════════════════════════════════════
// GABUNGAN (viewer / ikon / ghost preview — statis, 1 mesh)
// ══════════════════════════════════════════════════════════════════════════

/**
 * makeSwitchGeometry(THREE, state) — state 'off' (DEFAULT: indikator MERAH,
 * bilah 150° = jam 10) atau 'on' (HIJAU, bilah 30° = jam 2).
 * Putaran pada SUMBU Z di depan kubah (sapuan jarum jam lewat puncak).
 */
export function makeSwitchGeometry(THREE, state) {
  const on = state === 'on';
  const faces = [], cols = [], scales = [];
  _housingFaces(faces, cols, scales);
  _indicatorFaces(faces, cols, scales, on ? SW_GREEN : SW_RED);
  if (SW_HAS_LEVER) _barFaces(faces, cols, scales, on ? SW_ON_TILT : SW_OFF_TILT);
  const g = _build(THREE, faces);
  _paint(THREE, g, faces, cols, scales);
  g.scale(SW_SCALE, SW_SCALE, SW_SCALE);
  return g;
}

// ══════════════════════════════════════════════════════════════════════════
// FASE 2 — MEKANIK KLIK-TOGGLE (perintah pemilik 2026-11-25/27)
// "harusnya bisa di klik ... ada animasi kayak muter ke arah sebaliknya dan
//  yang awalnya hijau jadi merah gitu!" → kotak + KUBAH DIAM; BILAH berputar
//  150° ↔ 30° pada SUMBU Z (jarum jam di muka depan), indikator tukar warna.
// ══════════════════════════════════════════════════════════════════════════

function _buangAnak(block, flag) {
  const buang = [];
  block.children.forEach((c) => { if (c.userData && c.userData[flag]) buang.push(c); });
  buang.forEach((c) => {
    block.remove(c);
    try { c.geometry.dispose(); } catch (e) {}
  });
}

/** Tukar pita indikator ke merah/hijau. Aman dipanggil berulang. */
export function setSwitchIndicator(THREE, block, on) {
  const st = block && block.userData && block.userData.sw;
  if (!st) return null;
  _buangAnak(block, 'isSwitchIndicator');
  const ind = new THREE.Mesh(makeSwitchIndicatorGeometry(THREE, on ? 'green' : 'red'), block.material);
  ind.userData.isSwitchIndicator = true;
  ind.receiveShadow = true;
  block.add(ind);
  st.indicator = ind;
  st.on = !!on;
  return ind;
}

/** Pasang/bangun ulang bagian saklar pada block. Aman dipanggil berulang
 *  (place, clone, mirror, restore/undo, ghost). `on` = keadaan NYALA. */
export function attachSwitchParts(THREE, block, on) {
  if (!block || !block.userData) return null;
  _buangAnak(block, 'isSwitchPaddle');
  _buangAnak(block, 'isSwitchIndicator');
  // kotak: ganti geometri blok (gabungan → kotak + kubah saja)
  const lama = block.geometry;
  const hg = makeSwitchHousingGeometry(THREE);
  block.geometry = hg;
  try { if (lama && lama !== hg && lama.dispose) lama.dispose(); } catch (e) {}
  const paddle = SW_HAS_LEVER ? new THREE.Mesh(makeSwitchPaddleGeometry(THREE), block.material) : null;
  if (paddle) {
    paddle.userData.isSwitchPaddle = true;
    // poros = pusat kubah (x 0, y SW_PIVOT_Y) di bidang tengah kotak (z 0)
    paddle.position.set(0, SW_PIVOT_Y, SW_PIVOT_Z);
    const a0 = on ? SW_ON_TILT : SW_OFF_TILT;
    paddle.rotation.z = a0;                     // SUMBU PUTAR Z (jarum jam)
    // tebal bilah = PERSIS tebal kubah → muka samping keduanya koplanar.
    // Z-fight diselesaikan polygonOffset (perintah Claude bab 254), bukan
    // dengan melebarkan bilah: bilah digeser 1 unit ke arah kamera.
    if (block.material && block.material.clone) {
      const matPaddle = block.material.clone();
      matPaddle.polygonOffset = true;
      matPaddle.polygonOffsetFactor = -1;
      matPaddle.polygonOffsetUnits = -1;
      paddle.material = matPaddle;
    }
    paddle.castShadow = true;
    paddle.receiveShadow = true;
    block.add(paddle);
  }
  block.userData.isSwitch = true;
  // BAB 300: `onAngle`/`offAngle` = sudut TUJUAN per blok, bukan konstanta.
  // AKAR: blok hasil cermin punya sudut bertanda BERBALIK (−0,5236 / −2,618).
  // Handler klik yang memakai konstanta absolut membuat tuas melompat ke
  // orientasi tak-tercermin. Dengan target per blok, klik pada blok hasil
  // cermin tetap bergerak di sisi yang benar. Blok normal: nilai sama dengan
  // konstanta → perilaku lama UTUH.
  block.userData.sw = { on: !!on, angle: on ? SW_ON_TILT : SW_OFF_TILT,
                        target: on ? SW_ON_TILT : SW_OFF_TILT, paddle, indicator: null,
                        onAngle: SW_ON_TILT, offAngle: SW_OFF_TILT };
  setSwitchIndicator(THREE, block, !!on);
  // Warna cat yang pernah diterapkan ikut dipulihkan: fungsi ini membangun
  // ULANG geometri (kubah + bilah), jadi tanpa repaint warna cat akan hilang
  // saat restore/undo, clone, mirror, atau load.
  const _pc = block.material && block.material.userData && block.material.userData.paintColor;
  if (_pc) {
    try { paintSwitchLever(THREE, block, _pc); } catch (e) {}
  }
  return paddle;
}

/** Ambil anak bilah (null kalau belum ada). */
export function getSwitchPaddle(block) {
  if (!block) return null;
  for (let i = 0; i < block.children.length; i++) {
    const c = block.children[i];
    if (c.userData && c.userData.isSwitchPaddle) return c;
  }
  return null;
}

/**
 * CAT SWITCH — HANYA bilah (tuas balok pegangan) + kubah setengah lingkaran.
 * Perintah pemilik 2026-11-29: "yang berubah warnanya itu yang tuas balok
 * pegangan saklar dan gulungan setengah lingkaran yang warna putih itu…
 * sisanya tidak berubah". Kotak/badan + pelat indikator merah/hijau TIDAK
 * disentuh.
 *
 * Cara kerja: geometry saklar membawa atribut `leverMask` (1 = kubah/bilah)
 * + `shadeFactor` (0,86–1,0) dari _paint(). Repaint hanya vertex mask=1,
 * warna = target × shade → gradasi asli tetap utuh (tidak jadi warna rata).
 *
 * Dipakai oleh: tool Paint (applyPaint) + restoreState (undo/redo) +
 * attachSwitchParts (clone/mirror/restore otomatis ikut warna).
 */
export function paintSwitchLever(THREE, block, hex) {
  if (!block || !hex) return false;
  const col = new THREE.Color(hex);
  const geos = [];
  if (block.geometry) geos.push(block.geometry);
  const paddle = getSwitchPaddle(block);
  if (paddle && paddle.geometry) geos.push(paddle.geometry);

  let touched = false;
  for (const g of geos) {
    const mask = g.getAttribute ? g.getAttribute('leverMask') : null;
    const part = g.getAttribute ? g.getAttribute('partMask') : null;
    const c = g.getAttribute ? g.getAttribute('color') : null;
    if (!c) continue;
    if (!part && !mask) continue;
    const shade = g.getAttribute('shadeFactor');
    for (let i = 0; i < c.count; i++) {
      // Allowlist BAB 301: partMask 1 = bilah+kubah; 2 = bingkai (immutable).
      // Geometri lama tanpa partMask → jatuh ke leverMask.
      const boleh = part ? (part.getX(i) === 1) : (mask.getX(i) >= 0.5);
      if (!boleh) continue;
      const s = shade ? shade.getX(i) : 1;
      c.setXYZ(i, Math.min(1, col.r * s), Math.min(1, col.g * s), Math.min(1, col.b * s));
      touched = true;
    }
    c.needsUpdate = true;
  }
  if (!touched) return false;

  // Simpan warna untuk snapshot undo/redo (dan supaya clone/mirror ikut).
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  for (const m of mats) {
    if (!m) continue;
    m.userData = m.userData || {};
    m.userData.paintColor = hex;
  }
  const pm = paddle && paddle.material;
  if (pm && pm !== block.material) {
    pm.userData = pm.userData || {};
    pm.userData.paintColor = hex;
  }
  return true;
}

/** Lama animasi bilah (ms). Pemilik 27 Nov: "cuman ada animasi nya! gak tiba
 *  tiba langsung berubah seperti di foto!" → gerak WAJIB terlihat bertahap.
 *  420 ms = jelas terlihat, tidak lambat. */
export const SW_ANIM_MS = 420;

function _nowMs() {
  return (typeof performance !== 'undefined' && performance.now)
    ? performance.now() : Date.now();
}

/** Animasi bilah: TWEEN waktu (ease-in-out kubik) 420 ms, dua arah.
 *  Hanya `paddle.rotation.z` yang berubah — kotak, kubah diam, geometri
 *  tidak disentuh (pesan pemilik: "gak ada yang berubah"). */
export function stepSwitch(block) {
  const st = block && block.userData && block.userData.sw;
  if (!st) return;
  const paddle = st.paddle || getSwitchPaddle(block);
  if (!paddle) return;
  st.paddle = paddle;

  // mulai tween baru kalau target berubah (klik) atau belum punya tween
  if (!st.tw || st.tw.to !== st.target) {
    if (Math.abs(st.angle - st.target) < 1e-6) {
      st.angle = st.target;
      st.tw = null;
      paddle.rotation.z = st.angle;
      return;
    }
    st.tw = { from: st.angle, to: st.target, t0: _nowMs() };
  }

  const k = Math.min(1, (_nowMs() - st.tw.t0) / SW_ANIM_MS);
  // ease-in-out kubik: mulai pelan, tengah cepat, akhir pelan
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  st.angle = st.tw.from + (st.tw.to - st.tw.from) * e;
  if (k >= 1) {
    st.angle = st.tw.to;
    st.tw = null;
  }
  paddle.rotation.z = st.angle;     // sumbu Z, ujung menyapu seperti jarum jam
}
