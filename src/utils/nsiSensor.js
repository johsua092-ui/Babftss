// ══════════════════════════════════════════════════════════════════════════
// nsiSensor.js — NSI LEVEL 3 "SENSOR BLOCK" (SI + NSI mechanical INPUT)
// ══════════════════════════════════════════════════════════════════════════
// PERINTAH PEMILIK (2026-12-02, verbatim inti):
//   "dia itu adalah NSI yang jadi SI sekaligus NSI mechanical input! dan tentu
//    saja dia tidak bisa di cat ... ada peringatan ini tidak bisa diubah
//    warnanya ... state default collision off ... syarat logikanya wajib nembus
//    ke tubuh atau areanya dia kalau mau nyala ... warna defaultnya merah
//    berarti off ... bisa berubah jadi hijau bila ada block yang di unanchored
//    diatas dia lalu jatuh ke dia ... bila block yang ke unanchored ini keluar
//    dari area sensor block maka kembali merah ... dia juga berekasi terhadap
//    avatar player ... jika sensor block dijatuhkan dalam kondisi collision
//    off lalu menembus sesuatu maka dia bisa ngasih sinyal on."
//
// BENTUK (foto pemilik + review CLAUDE r1, sesi 80c2f8f3, 2026-12-03):
//   • KUBUS 1:1:1, sudut tajam, TANPA tonjolan → bbox rangka = kubus (±1e-4).
//   • 12 rusuk opaque, tebal 4% sisi (REVISI PEMILIK 2026-12-04, bab 308:
//     "garis outline kotak ini tipis lah, ini ketebalan" → 0,06 jadi 0,04).
//   • 6 PANEL kaca MENEMPEL rangka (ujung panel = garis tengah rusuk,
//     tumpang tindih t/2) → TANPA celah gelap/putih.
//   • DIAGONAL SILANG DIHAPUS TOTAL (perintah pemilik 2026-12-04): dinilai
//     jelek. Jangan dikembalikan tanpa perintah eksplisit.
//   • Frame OFF #E41C1C; panel #E02020 dengan ALPHA per sisi
//     (atas 0,80 / kanan 0,55 / lain 0,25 / bawah 0,30) — kontras lewat
//     opasitas, BUKAN pengali kecerahan (Claude P0).
//     REVISI PEMILIK bab 311 (2026-12-05): "sisi-sisi dindingnya masih kurang
//     transparan" → alpha panel runtime 0,40–0,50 diturunkan ke 0,24–0,30.
//   • Rusuk belakang diredupkan 0,7 (petunjuk kedalaman).
//   • Pantulan beda per sudut = refraksi/alpha, BUKAN geometri berbeda.
//
// DETEKSI:
//   • Volume deteksi = 0,44³ lokal (DETECT_MARGIN tetap 0,06 walau rangka
//     menipis, supaya perilaku deteksi yang sudah teruji tidak berubah).
//   • ON bila ada BLOCK lain ATAU AVATAR menembus volume; tetap ON selama
//     masih di dalam; OFF saat keluar.
//   • Collision default OFF (tembus). Bila pemilik menyalakan collision,
//     benda berhenti di permukaan → tidak masuk volume → tidak memicu.
// ══════════════════════════════════════════════════════════════════════════

export const NSI_SENSOR_SLUG = 'sensor_block';
export const NSI_SENSOR_NAME = 'Sensor Block';
export const NSI_SENSOR_SIZE = [1, 1, 1];      // 1 blok = 2 studs → 2×2×2
export const SENSOR_BBOX = [1, 1, 1];

// MERAH = OFF · HIJAU = ON (warna status, TIDAK bisa dicat pemilik).
// Claude r1: frame off #E41C1C; hijau disamakan saturasi (tidak ada foto acuan).
export const SENSOR_RED = '#E41C1C';
export const SENSOR_GREEN = '#1EC93F';

// Dimensi internal (satuan blok lokal).
const S = 1.0;              // sisi kubus
// REVISI PEMILIK 2026-12-04 (bab 308): rangka 6% dirasa TERLALU TEBAL →
// ditipiskan ke 4% sisi. Diagonal silang dihapus total (dianggap jelek).
const T = 0.04;             // tebal rangka — DUNIA, pada skala 1 = 4% sisi
const PANEL_TH = 0.006;     // tebal panel kaca — DUNIA
// ⚠️ JANGAN ikut menipis bersama T: volume deteksi (0,44³) adalah kontrak yang
// sudah teruji (`test_sensor_spawn_entry.mjs` mengunci ±0,88 pada skala 2).
const DETECT_MARGIN = 0.06;

const H = S / 2;             // 0,5
// Bab 309: tebal rangka yang di-BAKE ke geometri lokal WAJIB dibagi skala
// supaya tebal DI DUNIA tetap 0,04. Tanpa ini: scale 2× → 0,08, scale 3× →
// 0,12, dan scale per-sumbu (1,3,1) membuat 8 dari 12 rusuk menebal 3× hanya
// pada satu arah (terukur 0,04–0,12). Clamp lokal menjaga skala sangat kecil
// tetap menghasilkan geometri sah (panel tidak pernah berbalik tanda).
const T_LOCAL_MAX = 0.45;

/** Tebal rangka per sumbu LOKAL yang menghasilkan tebal dunia 0,04. */
export function sensorAxisThickness(scale) {
  const s = scale || { x: 1, y: 1, z: 1 };
  const one = (v) => Math.min(T_LOCAL_MAX, T / Math.max(1e-4, Math.abs(v || 1)));
  return { x: one(s.x), y: one(s.y), z: one(s.z) };
}

/** Tebal panel kaca lokal pada sumbu normal (dunia tetap 0,006). */
function _panelLocal(normalScale, axisThick) {
  return Math.min(axisThick, PANEL_TH / Math.max(1e-4, Math.abs(normalScale || 1)));
}

let _THREE_REF = null;

// Palet shading rangka per sisi (unlit; kontras panel lewat ALPHA).
const SH = { top: 1.0, bottom: 0.82, side: 0.92, back: 0.78 };  // 0,78: Claude r3 (0,70 terukur 0,61)

function _rgb(hex, k) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const h = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

// ── primitif: kotak 12 segitiga, warna ratа + shade + alpha ─────────────────
function _box(faces, cols, shades, alphas, kinds, x0, x1, y0, y1, z0, z1, hex, shTop, alpha, flat, kind) {
  const P = (x, y, z) => [x, y, z];
  const Q = (pts, sh, al) => { faces.push(pts); cols.push(_rgb(hex, sh)); shades.push(sh); alphas.push(al == null ? 1 : al); kinds.push(kind == null ? 0 : kind); };
  if (flat) {
    // Claude r2 (ikon): SATU nada per rusuk — tanpa muka terang/gelap ganda.
    Q([P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], shTop, alpha);
    Q([P(x0,y0,z0), P(x0,y1,z0), P(x1,y1,z0), P(x1,y0,z0)], shTop, alpha); // -Z FLIP (winding outward)
    Q([P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], shTop, alpha);
    Q([P(x0,y1,z0), P(x0,y1,z1), P(x1,y1,z1), P(x1,y1,z0)], shTop, alpha); // +Y FLIP (winding outward)
    Q([P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], shTop, alpha);
    Q([P(x1,y0,z0), P(x1,y1,z0), P(x1,y1,z1), P(x1,y0,z1)], shTop, alpha); // +X FLIP (winding outward)
    return;
  }
  Q([P(x0,y0,z1), P(x1,y0,z1), P(x1,y1,z1), P(x0,y1,z1)], shTop, alpha);            // +Z
  Q([P(x0,y0,z0), P(x0,y1,z0), P(x1,y1,z0), P(x1,y0,z0)], shTop * SH.back, alpha);  // -Z FLIP
  Q([P(x0,y0,z0), P(x1,y0,z0), P(x1,y0,z1), P(x0,y0,z1)], shTop * SH.bottom, alpha);// -Y
  Q([P(x0,y1,z0), P(x0,y1,z1), P(x1,y1,z1), P(x1,y1,z0)], shTop * SH.top, alpha);   // +Y FLIP
  Q([P(x0,y0,z0), P(x0,y0,z1), P(x0,y1,z1), P(x0,y1,z0)], shTop * SH.back, alpha);  // -X
  Q([P(x1,y0,z0), P(x1,y1,z0), P(x1,y1,z1), P(x1,y0,z1)], shTop * SH.side, alpha);  // +X FLIP
}

function _build(THREE, faces, cols, shades, alphas, kinds) {
  const pos = [];
  for (const f of faces) {
    if (f.length === 4) pos.push(...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3]);
    else pos.push(...f[0], ...f[1], ...f[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const n = pos.length / 3;
  const col = new Float32Array(n * 4);          // RGBA — Claude r1 (alpha per sisi)
  const shade = new Float32Array(n);
  const c = new THREE.Color();
  let vi = 0;
  for (let f = 0; f < faces.length; f++) {
    c.set(cols[f]);
    const sh = shades[f];
    const al = alphas[f] == null ? 1 : alphas[f];
    const vCnt = faces[f].length === 4 ? 6 : 3;
    for (let k = 0; k < vCnt; k++) {
      col[vi * 4] = Math.min(1, c.r * sh);
      col[vi * 4 + 1] = Math.min(1, c.g * sh);
      col[vi * 4 + 2] = Math.min(1, c.b * sh);
      col[vi * 4 + 3] = al;
      shade[vi] = sh;
      vi++;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('shadeFactor', new THREE.BufferAttribute(shade, 1));
  const kd = new Float32Array(n);
  for (let f = 0, vi2 = 0; f < faces.length; f++) {
    const vCnt = faces[f].length === 4 ? 6 : 3;
    const kk = kinds[f] == null ? 0 : kinds[f];
    for (let k = 0; k < vCnt; k++) kd[vi2++] = kk;
  }
  geo.setAttribute('partKind', new THREE.BufferAttribute(kd, 1)); // 0=rangka 1=panel 2=diagonal
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ── RANGKA: 12 rusuk, SEMUA FLUSH dengan muka kubus (bbox = 1,000) ──────────
// `thick` = tebal per sumbu LOKAL (lihat sensorAxisThickness). Tanpa argumen =
// tebal standar 0,04 (dipakai ikon/pratinjau). Urutan kotak WAJIB tetap
// 4 rusuk-X, 4 rusuk-Y, 4 rusuk-Z — `test_sensor_scale_thickness.mjs` mengukur
// tebal dengan memotong buffer per 36 vertex.
export function makeSensorFrameGeometry(THREE, thick) {
  _THREE_REF = THREE;
  const faces = [], cols = [], shades = [], alphas = [], kinds = [];
  const K = thick || { x: T, y: T, z: T };
  // pusat rusuk sumbu a = ±(H − Ka/2); muka LUAR rusuk tetap flush di ±H
  const cx = H - K.x / 2, cy = H - K.y / 2, cz = H - K.z / 2;
  // 4 rusuk sepanjang X (di y=±cy, z=±cz)
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    _box(faces, cols, shades, alphas, kinds, -H, H, sy * cy - K.y / 2, sy * cy + K.y / 2, sz * cz - K.z / 2, sz * cz + K.z / 2, SENSOR_RED, 1.0, 1, true, 0);
  }
  // 4 rusuk sepanjang Y (di x=±cx, z=±cz)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    _box(faces, cols, shades, alphas, kinds, sx * cx - K.x / 2, sx * cx + K.x / 2, -H + K.y, H - K.y, sz * cz - K.z / 2, sz * cz + K.z / 2, SENSOR_RED, 1.0, 1, true, 0);
  }
  // 4 rusuk sepanjang Z (di x=±cx, y=±cy)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    _box(faces, cols, shades, alphas, kinds, sx * cx - K.x / 2, sx * cx + K.x / 2, sy * cy - K.y / 2, sy * cy + K.y / 2, -H + K.z, H - K.z, SENSOR_RED, 1.0, 1, true, 0);
  }
  return _build(THREE, faces, cols, shades, alphas, kinds);
}

// ── PANEL KACA: 6 bidang MENEMPEL rusuk (tanpa celah) ───────────────────────
// Alpha AWAL per sisi (ikon/pratinjau + frame pertama sebelum view-cue).
// REVISI PEMILIK bab 311 (2026-12-05): "sisi-sisi dindingnya masih kurang
// transparan" → seluruh nilai diturunkan ±40%. Di simulator nilai ini DITIMPA
// tiap frame oleh updateSensorViewCues (GLASS_ALPHA_RUNTIME di bawah).
const GLASS_ALPHA = { py: 0.42, px: 0.34, ny: 0.28, other: 0.28 };
// alphaTest kaca. WAJIB jauh di bawah alpha panel runtime (0,24), kalau tidak
// panel sisi jauh TERBUANG (alpha 0,24 < alphaTest lama 0,25) pada Sensor yang
// materialnya dibuat sebelum bab 311. Nilai ini juga disinkronkan tiap frame
// oleh updateSensorViewCues supaya Sensor LAMA di scene ikut benar.
const GLASS_ALPHA_TEST = 0.08;

export function makeSensorGlassGeometry(THREE, thick, scale) {
  _THREE_REF = THREE;
  const faces = [], cols = [], shades = [], alphas = [], kinds = [];
  const K = thick || { x: T, y: T, z: T };
  const sc = scale || { x: 1, y: 1, z: 1 };
  // setengah-lebar panel = garis TENGAH rusuk (ujung panel menutup celah)
  const hx = H - K.x / 2, hy = H - K.y / 2, hz = H - K.z / 2;
  // tebal panel ikut kompensasi skala supaya tetap 0,006 di dunia
  const tx = _panelLocal(sc.x, K.x), ty = _panelLocal(sc.y, K.y), tz = _panelLocal(sc.z, K.z);
  const glassHex = '#E02020';   // Claude P0
  // 6 panel — tanpa celah, ujung panel tepat di garis tengah rusuk
  _box(faces, cols, shades, alphas, kinds, -hx, hx, -hy, hy, hz - tz / 2, hz + tz / 2, glassHex, 1.0, GLASS_ALPHA.other, true, 1);      // +Z
  _box(faces, cols, shades, alphas, kinds, -hx, hx, -hy, hy, -hz - tz / 2, -hz + tz / 2, glassHex, 1.0, GLASS_ALPHA.other, true, 1);   // -Z
  _box(faces, cols, shades, alphas, kinds, -hx, hx, hy - ty / 2, hy + ty / 2, -hz, hz, glassHex, 1.0, GLASS_ALPHA.py, true, 1);         // +Y atas
  _box(faces, cols, shades, alphas, kinds, -hx, hx, -hy - ty / 2, -hy + ty / 2, -hz, hz, glassHex, 1.0, GLASS_ALPHA.ny, true, 1);      // -Y bawah
  _box(faces, cols, shades, alphas, kinds, hx - tx / 2, hx + tx / 2, -hy, hy, -hz, hz, glassHex, 1.0, GLASS_ALPHA.px, true, 1);         // +X kanan
  _box(faces, cols, shades, alphas, kinds, -hx - tx / 2, -hx + tx / 2, -hy, hy, -hz, hz, glassHex, 1.0, GLASS_ALPHA.other, true, 1);   // -X
  // ⚠️ DIAGONAL SILANG DIHAPUS (perintah pemilik 2026-12-04, bab 308):
  //    "garis diagonal miring disetiap sisi sensor block ini hapus dan jelek
  //    banget". Jangan dikembalikan tanpa perintah eksplisit.
  return _build(THREE, faces, cols, shades, alphas, kinds);
}

// ── geometri gabungan (ikon / pratinjau) ──────────────────────────────────
export function makeSensorGeometry(THREE) {
  const gf = makeSensorFrameGeometry(THREE);
  const gg = makeSensorGlassGeometry(THREE);
  const a = gf.getAttribute('position');
  const b = gg.getAttribute('position');
  const ca = gf.getAttribute('color');
  const cb = gg.getAttribute('color');
  const pos = new Float32Array(a.count * 3 + b.count * 3);
  pos.set(a.array, 0); pos.set(b.array, a.count * 3);
  const col = new Float32Array(ca.count * 4 + cb.count * 4);
  col.set(ca.array, 0); col.set(cb.array, ca.count * 4);
  const ka = gf.getAttribute('partKind'), kb = gg.getAttribute('partKind');
  const kind = new Float32Array(ka.count + kb.count);
  kind.set(ka.array, 0); kind.set(kb.array, ka.count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('partKind', new THREE.BufferAttribute(kind, 1));
  geo.computeVertexNormals();
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}

// ── STATE ─────────────────────────────────────────────────────────────────
/** Cat ulang rangka + panel sesuai status (MERAH=off, HIJAU=on). Alpha panel
 *  TIDAK diubah (pantulan lewat alpha, bukan warna — Claude r1). */
export function setSensorState(THREE, block, on) {
  if (!block) return false;
  const st = block.userData && block.userData.sensor;
  const hex = on ? SENSOR_GREEN : SENSOR_RED;
  const apply = (geo, k) => {
    if (!geo) return;
    const c = geo.getAttribute('color');
    const sh = geo.getAttribute('shadeFactor');
    if (!c) return;
    const base = new THREE.Color(_rgb(hex, k));
    for (let i = 0; i < c.count; i++) {
      const s = sh ? sh.getX(i) : 1;
      c.setXYZW(i, Math.min(1, base.r * s), Math.min(1, base.g * s), Math.min(1, base.b * s), c.getW(i));
    }
    c.needsUpdate = true;
  };
  apply(block.geometry, 1.0);
  if (st && st.glass) apply(st.glass.geometry, 1.0);
  if (st) st.on = !!on;
  return true;
}

/** Bangun rangka + panel pada block (idempoten, dipakai place/clone/mirror/restore). */
export function attachSensorParts(THREE, block, on) {
  _THREE_REF = THREE;
  if (!block || !block.userData) return null;
  // Bab 309: tebal lokal mengikuti skala block SAAT INI, supaya tebal dunia
  // tetap 0,04 sejak block pertama kali terbentuk.
  const _mag = _skalaBlock(block);
  const K = sensorAxisThickness(_mag);
  const buang = block.children.filter(c => c.userData && c.userData.isSensorGlass);
  buang.forEach(c => { block.remove(c); try { c.geometry && c.geometry.dispose(); } catch (e) {} });
  const lama = block.geometry;
  block.geometry = makeSensorFrameGeometry(THREE, K);
  try { if (lama && lama !== block.geometry) lama.dispose(); } catch (e) {}
  try {
    if (!(block.material && block.material.isMeshBasicMaterial && block.material.vertexColors)) {
      const lamaM = block.material;
      block.material = _rootMaterial(THREE);
      try { if (lamaM && !Array.isArray(lamaM)) lamaM.dispose(); } catch (e) {}
    }
  } catch (e) {}
  const glass = new THREE.Mesh(makeSensorGlassGeometry(THREE, K, _mag), _glassMaterial(THREE, block));
  glass.userData.isSensorGlass = true;
  glass.castShadow = false;
  glass.receiveShadow = false;
  glass.renderOrder = 2;
  block.add(glass);
  block.userData.isSensor = true;
  block.userData.sensor = Object.assign({ on: !!on }, block.userData.sensor || {}, { on: !!on, glass });
  // collision OFF secara default (hanya bila belum pernah di-set pemilik)
  if (typeof block.userData.noCollision !== 'boolean') block.userData.noCollision = true;
  _tandaiSkalaBangun(block);
  setSensorState(THREE, block, !!on);
  return glass;
}

/** Perbesaran skala efektif per sumbu LOKAL block (sendiri × semua parent).
 *  Parent disertakan karena seleksi ganda men-scale lewat group gizmo; bila
 *  hanya `block.scale` yang dibaca, rangka menebal selama drag multi-select. */
function _skalaBlock(block) {
  let x = 1, y = 1, z = 1;
  for (let n = block; n; n = n.parent) {
    const s = n.scale;
    if (!s) continue;
    x *= Math.abs(s.x || 1); y *= Math.abs(s.y || 1); z *= Math.abs(s.z || 1);
  }
  return { x, y, z };
}

function _skalaSama(a, b) {
  return !!a && !!b && Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4 && Math.abs(a.z - b.z) < 1e-4;
}

function _tandaiSkalaBangun(block) {
  const st = block.userData && block.userData.sensor;
  if (st) st.builtScale = _skalaBlock(block);
}

/** Bab 309 — bangun ulang geometri Sensor bila SKALA berubah, dengan tebal lokal
 *  yang dibagi skala → tebal DI DUNIA tetap 0,04 (perintah pemilik: "harusnya
 *  tetap tipis kayak awal"). Dipanggil tiap frame dari loop animasi; no-op
 *  murah bila skala tidak berubah. Mesh, material, kaca, dan status TIDAK
 *  diganti — hanya geometri. Mengembalikan true bila memang dibangun ulang. */
export function applySensorScaleCompensation(THREE, block) {
  const st = block && block.userData && block.userData.sensor;
  if (!st || !block.userData.isSensor || !block.geometry) return false;
  const skala = _skalaBlock(block);
  if (_skalaSama(st.builtScale, skala)) return false;
  const K = sensorAxisThickness(skala);
  const lamaRoot = block.geometry;
  block.geometry = makeSensorFrameGeometry(THREE, K);
  try { if (lamaRoot && lamaRoot !== block.geometry) lamaRoot.dispose(); } catch (e) {}
  if (st.glass) {
    const lamaGlass = st.glass.geometry;
    st.glass.geometry = makeSensorGlassGeometry(THREE, K, skala);
    try { if (lamaGlass && lamaGlass !== st.glass.geometry) lamaGlass.dispose(); } catch (e) {}
  }
  st.builtScale = skala;
  setSensorState(THREE, block, !!st.on);
  return true;
}

// ── BAB 313: TRANSPARANSI LEWAT TOOL PROPERTY (aturan pemilik) ────────────
// "dia hanyalah ngaruh efeknya bila user set transparansinya 0% berarti
//  kelihatan dan juga 100% berarti invisible! nah diluar yang saya sebutkan itu
//  maka tidak akan berpengaruh apapu kepada sensor block."
// Invisible di sini lewat MATERIAL (bukan block.visible — syncMeshesToChunks
// memaksa mesh.visible = true tiap frame): rangka opacity 0, kaca disembunyikan.
// Deteksi Sensor tetap jalan; outline alat tetap tergambar → Sensor yang
// invisible masih bisa di-hover/dipilih untuk dikembalikan ke 0%.

/** Satu-satunya nilai transparansi yang boleh mengubah Sensor: 0 dan 100. */
export function sensorTransparencyAllowed(pct) {
  const p = Math.round(Number(pct));
  return p === 0 || p === 100;
}

function _terapkanTransparansi(block, invisible) {
  let berubah = false;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  mats.forEach((m) => {
    if (!m) return;
    if (invisible) {
      if (m.transparent !== true || m.opacity !== 0 || m.depthWrite !== false) {
        m.transparent = true; m.opacity = 0; m.depthWrite = false; m.needsUpdate = true; berubah = true;
      }
    } else if (m.transparent !== false || m.opacity !== 1 || m.depthWrite !== true) {
      m.transparent = false; m.opacity = 1; m.depthWrite = true; m.needsUpdate = true; berubah = true;
    }
  });
  const st = block.userData && block.userData.sensor;
  const glass = st && st.glass;
  if (glass) {
    if (glass.visible !== !invisible) { glass.visible = !invisible; berubah = true; }
    const gm = glass.material;
    const target = invisible ? 0 : 1;
    if (gm && gm.opacity !== target) { gm.opacity = target; berubah = true; }
  }
  return berubah;
}

/** Set transparansi Sensor (dipanggil tool Property). Mengembalikan true bila
 *  diterapkan (0 atau 100); nilai lain DITOLAK tanpa mengubah apa pun. */
export function setSensorTransparency(block, pct) {
  if (!block || !block.userData || !block.userData.isSensor) return false;
  if (!sensorTransparencyAllowed(pct)) return false;
  block.userData.transparencyPct = Math.round(Number(pct));
  _terapkanTransparansi(block, block.userData.transparencyPct === 100);
  return true;
}

/** Dipanggil tiap frame dari loop animasi: menegakkan tampilan Sensor sesuai
 *  `userData.transparencyPct` (material/kaca bisa dibuat ulang oleh
 *  attachSensorParts pada restore/clone). No-op murah bila sudah sesuai. */
export function syncSensorTransparency(block) {
  const ud = block && block.userData;
  if (!ud || !ud.isSensor) return false;
  return _terapkanTransparansi(block, ud.transparencyPct === 100);
}

/** Claude r2: scene gelap (#8A1010 vs spek #E41C1C) karena material Standard
 *  + lampu. Sensor = unlit vertex-color (shade ditanam) → paksa MeshBasic. */
function _rootMaterial(THREE) {
  return new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.FrontSide });
}

function _glassMaterial(THREE, block) {
  let mat;
  try {
    mat = Array.isArray(block.material) ? block.material[0].clone() : block.material.clone();
  } catch (e) {
    mat = new THREE.MeshStandardMaterial({ vertexColors: true });
  }
  mat.vertexColors = true;
  mat.transparent = true;
  mat.opacity = 1;              // alpha datang dari vertex color RGBA
  // bab 311: WAJIB jauh di bawah alpha panel (0,24) supaya panel tidak terbuang.
  // (Alasan lama "buang diagonal jauh" sudah tidak berlaku: diagonal dihapus bab 308.)
  mat.alphaTest = GLASS_ALPHA_TEST;
  mat.depthWrite = false;
  // FrontSide (BUKAN DoubleSide): panel kotak punya muka luar+ dalam; DoubleSide
  // menggambar 2x → alpha menumpuk (0,25 → 0,44) dan kaca hilang identitasnya
  // (terukur Claude r3: panel sewarna rangka). Rangka tetap DoubleSide.
  mat.side = THREE.FrontSide;
  if ('roughness' in mat) mat.roughness = 0.18;
  if ('metalness' in mat) mat.metalness = 0.05;
  return mat;
}

/** Ambil panel kaca (untuk audit). */
export function getSensorGlass(block) {
  if (!block) return null;
  for (const c of block.children) if (c.userData && c.userData.isSensorGlass) return c;
  return null;
}

/** Setengah-sisi volume deteksi (lokal, setelah margin). */
export function sensorHalfExtent(block) {
  const sc = block && block.scale ? Math.abs((block.scale.x + block.scale.y + block.scale.z) / 3) : 1;
  return (S / 2 - DETECT_MARGIN) * sc;
}

/** Box3 volume deteksi di dunia. */
export function sensorWorldBox(THREE, block) {
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  block.getWorldPosition(p);
  if (block.getWorldScale) block.getWorldScale(s);
  else if (block.scale) s.copy(block.scale);
  const h = S / 2 - DETECT_MARGIN;
  const hx = h * Math.abs(s.x);
  const hy = h * Math.abs(s.y);
  const hz = h * Math.abs(s.z);
  return new THREE.Box3(
    new THREE.Vector3(p.x - hx, p.y - hy, p.z - hz),
    new THREE.Vector3(p.x + hx, p.y + hy, p.z + hz)
  );
}

/** Posisi SPAWN block (saat benar-benar ditaruh) — sumber kebenaran untuk
 *  membedakan "block DITARUH di perut" vs "block JATUH masuk dari luar".
 *  Tanpa spawnPos (block lama / clone / mirror) → true = perilaku lama utuh. */
export function spawnBoxOutside(THREE, block, sensorBox) {
  if (!block || !sensorBox) return true;
  const sp = block.userData && block.userData.spawnPos;
  if (!sp) return true;
  const g = block.geometry;
  if (!g) return true;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  if (!bb) return true;
  const s = new THREE.Vector3(1, 1, 1);
  if (block.getWorldScale) block.getWorldScale(s);
  else if (block.scale) s.set(block.scale.x, block.scale.y, block.scale.z);
  const hx = Math.abs((bb.max.x - bb.min.x) / 2 * s.x);
  const hy = Math.abs((bb.max.y - bb.min.y) / 2 * s.y);
  const hz = Math.abs((bb.max.z - bb.min.z) / 2 * s.z);
  const spawnBox = new THREE.Box3(
    new THREE.Vector3(sp.x - hx, sp.y - hy, sp.z - hz),
    new THREE.Vector3(sp.x + hx, sp.y + hy, sp.z + hz)
  );
  return !spawnBox.intersectsBox(sensorBox);
}

/** Box3 kasar sebuah block (dari boundingBox geometri × skala dunia). */
export function blockWorldBox(THREE, block, cache) {
  const g = block.geometry;
  if (!g) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  if (!bb) return null;
  const p = new THREE.Vector3();
  block.getWorldPosition(p);
  const s = new THREE.Vector3();
  block.getWorldScale(s);
  const hx = Math.abs((bb.max.x - bb.min.x) / 2 * s.x);
  const hy = Math.abs((bb.max.y - bb.min.y) / 2 * s.y);
  const hz = Math.abs((bb.max.z - bb.min.z) / 2 * s.z);
  return new THREE.Box3(
    new THREE.Vector3(p.x - hx, p.y - hy, p.z - hz),
    new THREE.Vector3(p.x + hx, p.y + hy, p.z + hz)
  );
}

// ══ Claude r4 P0 — VIEW CUE RELATIF KAMERA ════════════════════════════════
// Peredupan rusuk TIDAK BOLEH statis di sumbu dunia (terbukti terbalik di yaw
// 180/270). Dihitung per frame:
//   facing = dot(normal, arah ke kamera)
//   rangka : facing>0.08 → 1.0 ; facing<-0.08 → 0.70 ; selingan 0.85 (hysteresis)
//   panel  : alpha = GLASS_ALPHA_RUNTIME.far + nearAdd·t → 0,24 jauh / 0,30 dekat
//            (bab 311, perintah pemilik "masih kurang transparan"; sebelum 0,40–0,50)
// (bab 308: diagonal dihapus, jadi tidak ada lagi partKind 2.)
// Alpha panel RUNTIME (bab 311). TERUKUR di app sebelum revisi: 0,40–0,50 →
// opasitas menembus satu muka (2 lapis) 0,64–0,75 = terasa buram.
// Sekarang 0,24–0,30 → 0,42–0,51. Jangan naikkan tanpa perintah pemilik.
const GLASS_ALPHA_RUNTIME = { far: 0.24, nearAdd: 0.06 };

export function updateSensorViewCues(THREE, block, camPos) {
  if (!block || !block.geometry || !block.geometry.getAttribute('partKind')) return false;
  const st = block.userData && block.userData.sensor;
  const hex = st && st.on ? SENSOR_GREEN : SENSOR_RED;
  const center = new THREE.Vector3();
  block.getWorldPosition(center);
  const cNear = new THREE.Color(hex);
  // bab 311: Sensor yang materialnya dibuat SEBELUM revisi masih memakai
  // alphaTest 0,25 → panel alpha 0,24 akan terbuang. Sinkronkan di sini.
  const mat = st && st.glass && st.glass.material;
  if (mat && Math.abs((mat.alphaTest || 0) - GLASS_ALPHA_TEST) > 1e-6) mat.alphaTest = GLASS_ALPHA_TEST;
  const camV = new THREE.Vector3(camPos.x, camPos.y, camPos.z);
  const n = new THREE.Vector3();
  const planeP = new THREE.Vector3();
  const dV = new THREE.Vector3();
  const smooth = (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const apply = (geo) => {
    if (!geo) return;
    const col = geo.getAttribute('color');
    const nrm = geo.getAttribute('normal');
    const kind = geo.getAttribute('partKind');
    if (!col || !nrm || !kind) return;
    for (let i = 0; i < col.count; i++) {
      n.fromBufferAttribute(nrm, i);
      n.applyQuaternion(block.quaternion).normalize();
      // Uji BIDANG SISI (Claude r5): f = n·(kamera − (pusat + n·0,5))
      planeP.copy(center).addScaledVector(n, 0.5);
      dV.subVectors(camV, planeP);
      const f = n.dot(dV);
      const t = smooth(-0.05, 0.15, f);   // 0=jauh/edge-on, 1=dekat — TANPA memori
      const k = kind.getX(i);
      if (k === 0) {          // rangka
        const sh = 0.70 + 0.30 * t;
        col.setXYZW(i, Math.min(1, cNear.r * sh), Math.min(1, cNear.g * sh), Math.min(1, cNear.b * sh), col.getW(i));
      } else if (k === 1) {   // panel
        col.setXYZW(i, cNear.r, cNear.g, cNear.b, GLASS_ALPHA_RUNTIME.far + GLASS_ALPHA_RUNTIME.nearAdd * t);
      }
    }
    col.needsUpdate = true;
  };
  apply(block.geometry);
  if (st && st.glass) apply(st.glass.geometry);
  return true;
}
