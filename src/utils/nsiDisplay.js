// nsiDisplay.js — NSI L3 #47 "Display Block".
// NSI khusus: satu-satunya NSI yang BERUBAH JADI SI (bisa di-scale) SEKALIGUS
// berperan sebagai NSI mechanical OUTPUT (menerima sinyal binding).
//
// ══ GRID PROSEDURAL DI SHADER (trik final, 2026-12-13) ═════════════════════════
// PEMILIK (berulang, tegas): "grid DIAM di tempat, tidak boleh geser sama sekali,
// hanya boleh diam terpotong". Pendekatan lama (membangun ulang geometri tiap
// skala) SELALU bocor: kunci cache dibulatkan, seam berubah, frame tidak sinkron
// -> grid terlihat bergeser dan akhirnya "abu abu" saat ubin terbuang.
//
// SEKARANG grid dihitung di FRAGMENT SHADER dari posisi LOKAL dikali skala dari
// modelMatrix frame itu sendiri. Tidak ada rebuild, tidak ada cache, tidak ada
// frame yang tidak sinkron. Ubin tetap 0.5 studs di dunia, tepi terpotong oleh
// kubusnya sendiri, dan skala satu sumbu otomatis benar.
//
// MEKANIK: mode biasa = sinyal singkat (salin permanen, sumber tersambung
// pertama menang); Additive = campuran aditif selama ON, hitam saat OFF.

export const NSI_DISPLAY_SLUG = 'display_block';
export const NSI_DISPLAY_NAME = 'Display Block';
export const NSI_DISPLAY_LABEL = 'Display Block';

// ── ukuran: 2x2x2 STUDS = 1x1x1 BLOK (1 blok = 2 studs) sesuai database #47 ──
export const NSI_DISPLAY_SIZE = [1, 1, 1];

// ── grid ─────────────────────────────────────────────────────────────────
export const DISP_UBIN_STUDS = 0.5;              // 1 ubin = 0.5 studs (TETAP)
export const DISP_PITCH = DISP_UBIN_STUDS / 2;   // pitch dalam blok = 0.25

// ── palet ────────────────────────────────────────────────────────────────
const DISP_TILE = '#DCDCE0';
const DISP_SEAM = '#909098';
const DISP_SEAM_HITAM = '#E6E6EC';    // mode Additive: garis tipis TERANG
const DISP_BLACK = '#050505';
const DISP_SEAM_HALF = 0.006;          // setengah tebal seam (blok) ~4.8% pitch
const DISP_HITAM_PAKSA = 1000;         // ms: cat bertahan 1 detik

// state per blok di userData.display
function stOf(block) {
  if (!block.userData.display) {
    block.userData.display = {
      additive: false, warna: null, sumber: null, paksaHitamSampai: 0, uniforms: null,
    };
  }
  return block.userData.display;
}

/** Geometri Display = kubus 1 blok. Grid TIDAK di geometri (dihitung shader). */
export function makeDisplayGeometry(THREE) {
  const geo = new THREE.BoxGeometry(NSI_DISPLAY_SIZE[0], NSI_DISPLAY_SIZE[1], NSI_DISPLAY_SIZE[2]);
  geo.computeBoundingBox();
  return geo;
}

/**
 * Material Display: ShaderMaterial yang menggambar ubin + seam di ruang DUNIA.
 * Grid dihitung dari `modelMatrix` frame itu, jadi skalanya selalu yang terbaru.
 */
export function makeDisplayMaterial(THREE, o = {}) {
  const tile = new THREE.Color(o.additive ? DISP_BLACK : (o.warna || DISP_TILE));
  const seam = new THREE.Color(o.additive ? DISP_SEAM_HITAM : DISP_SEAM);
  const uniforms = {
    uTile: { value: tile },
    uSeam: { value: seam },
    uPitch: { value: DISP_PITCH },
    uSeamHalf: { value: DISP_SEAM_HALF },
    // ⚠️ FASE GRID (anti-geser): tool Scale mode 1 sisi MENGGESER obj.position
    // (startPos + offset, lihat scaleModes.applyScaleByMode). Tanpa kompensasi,
    // seluruh grid ikut pindah. uAnchor = pergeseran pusat sejak awal, dikurangi
    // ulang di shader supaya grid DIAM di ruang dunia.
    uAnchor: { value: new THREE.Vector3(0, 0, 0) },
    // ⚠️ ShaderMaterial TIDAK otomatis memakai mat.opacity (laporan pemilik
    // "kok gak ada perubahan": opacity 0.55 -> 0.07 tidak terlihat apa-apa).
    // Alpha WAJIB lewat uniform ini.
    uOpacity: { value: typeof o.opacity === 'number' ? o.opacity : 1.0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform vec3 uAnchor;
      varying vec3 vQ;    // koordinat ruang DUNIA (blok), dipetakan per sisi
      varying vec3 vNrm;
      void main() {
        // skala dunia tiap sumbu dari modelMatrix (sumber kebenaran, bukan userData)
        vec3 sc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        // posisi dunia blok + kompensasi pergeseran pusat -> grid diam
        vec3 posDunia = (modelMatrix * vec4(position, 1.0)).xyz - uAnchor;
        vQ = posDunia;
        vNrm = normalize(mat3(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTile;
      uniform vec3 uSeam;
      uniform float uPitch;
      uniform float uSeamHalf;
      uniform float uOpacity;
      varying vec3 vQ;
      varying vec3 vNrm;
      void main() {
        vec3 a = abs(normalize(vNrm));
        vec2 q = a.x > 0.5 ? vQ.zy : (a.y > 0.5 ? vQ.xz : vQ.xy);
        vec2 g = q / uPitch;
        vec2 f = abs(fract(g + 0.5) - 0.5) * uPitch;   // jarak DUNIA ke garis terdekat
        float d = min(f.x, f.y);
        // ⚠️ lebar anti-alias minimal: pada ikon/pratinjau kecil fwidth bisa
        // sangat kecil sehingga garis seam TIDAK tampak ("grid tidak kelihatan").
        float aa = max(fwidth(d), 0.0015);
        float seam = 1.0 - smoothstep(uSeamHalf - aa, uSeamHalf + aa, d);
        gl_FragColor = vec4(mix(uTile, uSeam, seam), uOpacity);
      }
    `,
  });
  mat.userData.isDisplayMaterial = true;
  mat.userData.uniformsDisplay = uniforms;
  return mat;
}

/**
 * Buat material Display SIAP GHOST (preview clone/mirror) dari material mana pun.
 * Ghost memakai material.clone(), dan shader tanpa `transparent` tampil gosong
 * hitam. Ghost = transparan + depthWrite mati + warna grid diredupkan, supaya
 * preview tetap menampilkan grid kotak-kotak.
 */
export function buatMaterialGhostDisplay(THREE, matAsal, o = {}) {
  const mat = matAsal && matAsal.clone ? matAsal.clone() : makeDisplayMaterial(THREE, o);
  mat.transparent = true;
  mat.depthWrite = false;
  mat.opacity = typeof o.opacity === 'number' ? o.opacity : 0.55;
  // ⚠️ clone() MEN-SHARE objek uniform (nilai bisa bukan Color), jadi jangan
  // mengubah value bersama: buat uniform BARU milik ghost sendiri.
  const uAsal = matAsal && matAsal.userData && matAsal.userData.uniformsDisplay;
  if (uAsal) {
    const u = mat.uniforms || (mat.uniforms = {});
    u.uTile = { value: new THREE.Color(0xDCDCE0) };
    u.uSeam = { value: new THREE.Color(0x909098) };
    u.uPitch = { value: uAsal.uPitch.value };
    u.uSeamHalf = { value: uAsal.uSeamHalf.value };
    u.uAnchor = { value: new THREE.Vector3(0, 0, 0) };
    u.uOpacity = { value: typeof o.opacity === 'number' ? o.opacity : 0.55 };
    if (uAsal.uTile && uAsal.uTile.value && uAsal.uTile.value.clone) {
      u.uTile.value.copy(uAsal.uTile.value).multiplyScalar(0.85);
    }
    if (uAsal.uSeam && uAsal.uSeam.value && uAsal.uSeam.value.clone) {
      u.uSeam.value.copy(uAsal.uSeam.value).multiplyScalar(0.85);
    }
    mat.userData.uniformsDisplay = u;
  }
  return mat;
}

/** Pasang/terapkan material Display pada blok (uniform per blok). */
export function attachDisplayParts(THREE, block, o = {}) {
  if (!block || !block.userData) return null;
  const st = stOf(block);
  if (o.additive !== undefined) st.additive = !!o.additive;
  if (o.warna !== undefined) st.warna = o.warna || null;
  if (o.sumber !== undefined) st.sumber = o.sumber || null;
  block.userData.isDisplay = true;
  block.userData.isBlock = true;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  let mat = mats.find((m) => m && m.userData && m.userData.isDisplayMaterial);
  if (!mat) {
    mat = makeDisplayMaterial(THREE, { additive: st.additive, warna: st.warna });
    block.material = mat;
  }
  const u = mat.userData.uniformsDisplay;
  st.uniforms = u;
  u.uTile.value.set(st.additive ? DISP_BLACK : (st.warna || DISP_TILE));
  u.uSeam.value.set(st.additive ? DISP_SEAM_HITAM : DISP_SEAM);
  return mat;
}

/** Warna yang mewakili sebuah blok (cat dulu, lalu warna material). */
export function warnaDariSumber(THREE, sumber) {
  if (!sumber) return null;
  const ud = sumber.userData || {};
  const mats = Array.isArray(sumber.material) ? sumber.material : [sumber.material];
  for (const m of mats) {
    const hex = m && m.userData && m.userData.paintColor;
    if (hex) return hex;
  }
  for (const k of ['gatePaintColor', 'paintColor']) {
    if (typeof ud[k] === 'string' && ud[k]) return ud[k];
  }
  if (ud.dl && typeof ud.dl.paintColor === 'string' && ud.dl.paintColor) return ud.dl.paintColor;
  if (ud.btn && typeof ud.btn.paintColor === 'string' && ud.btn.paintColor) return ud.btn.paintColor;
  for (const m of mats) {
    if (m && m.color) return '#' + m.color.getHexString();
  }
  return null;
}

/**
 * Campuran ADITIF warna cahaya (hukum dunia nyata): kanal dijumlah lalu
 * dijepit. Merah + biru = magenta, R+G+B = putih, 3x merah = merah.
 */
export function campurAditif(daftarHex) {
  if (!daftarHex || !daftarHex.length) return null;
  let r = 0, g = 0, b = 0;
  for (const hex of daftarHex) {
    if (!hex) continue;
    const h = String(hex).replace('#', '');
    if (h.length < 6) continue;
    r += parseInt(h.slice(0, 2), 16) / 255;
    g += parseInt(h.slice(2, 4), 16) / 255;
    b += parseInt(h.slice(4, 6), 16) / 255;
  }
  const ke = (v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0');
  return '#' + ke(r) + ke(g) + ke(b);
}

function setUbin(block, hex) {
  const st = block.userData.display;
  if (st && st.uniforms && hex) st.uniforms.uTile.value.set(hex);
}

/**
 * Terima sinyal dari sistem binding untuk SATU kabel.
 * @param {object} o { urutan?: urutan sambungan kabel, warnaSumber?: hex, kunci? }
 */
export function terimaSinyalDisplay(THREE, block, on, sumber, now, o = {}) {
  if (!block || !block.userData) return false;
  const st = stOf(block);
  if (!st.sumberUrut) st.sumberUrut = new Map();
  const kunci = o.kunci || (sumber && sumber.uuid) || 'x';
  const hexSumber = on ? (o.warnaSumber !== undefined ? o.warnaSumber : warnaDariSumber(THREE, sumber)) : null;
  const urutan = typeof o.urutan === 'number' ? o.urutan : ((st.sumberUrut.get(kunci) || {}).urutan || 0);
  // ⚠️ BUG TERUKUR 2026-12-13 (skenario 1): kalau entri ini dimasukkan ke peta
  // SEBELUM cek "ada sumber lain yang lebih dulu", ia menghitung DIRINYA SENDIRI
  // sebagai sumber lain -> selalu kalah menimpa. Cek dulu, baru simpan.
  const lain = [...st.sumberUrut.entries()].filter(([k, v]) => k !== kunci && v.on && v.warna);
  const adaYangLebihDulu = lain.some(([, v]) => v.urutan < urutan);
  // ⚠️ entry LAMA (level sebelumnya) WAJIB dibaca SEBELUM peta di-update.
  const entriLama = st.sumberUrut.get(kunci);
  st.sumberUrut.set(kunci, { on: !!on, warna: hexSumber, urutan });

  if (st.additive) {
    const aktif = [...st.sumberUrut.values()].filter((v) => v.on && v.warna);
    const hex = campurAditif(aktif.map((v) => v.warna));
    setUbin(block, hex || DISP_BLACK);
    return true;
  }

  // ⚠️ BUG TERUKUR 2026-12-13 ("mode biasa kadang terkunci pada 1 warna"):
  // dulu transisi naik dibaca dari peta KEDUA `__prevOn` yang TIDAK ikut
  // disinkronkan per frame. Kalau level berubah tanpa panggilan (kabel dilepas),
  // `__prevOn` tetap true selamanya -> transisi berikutnya tidak pernah
  // terdeteksi. SEKARANG satu sumber kebenaran: `sumberUrut` (entry SEBELUM
  // di-update), yang selalu disinkronkan oleh sinkronSumberDisplay.
  const naik = !!on && !(entriLama && entriLama.on);
  if (naik && hexSumber) {
    if (!adaYangLebihDulu) {
      st.warna = hexSumber;
      st.sumber = sumber && sumber.uuid;
      setUbin(block, hexSumber);
      return true;
    }
  }
  return false;
}

/** Tombol Additive di panel Property. */
export function setDisplayAdditive(THREE, block, additive, now) {
  if (!block) return;
  const st = stOf(block);
  st.additive = !!additive;
  const t = typeof now === 'number' ? now : Date.now();
  attachDisplayParts(THREE, block, { additive: st.additive, warna: st.additive ? null : st.warna });
  st.paksaHitamSampai = st.additive ? t + DISP_HITAM_PAKSA : 0;
}

/** Cat manual: hanya ubin. Di mode Additive cat bertahan ~1 detik. */
export function paintDisplay(THREE, block, hex, now) {
  if (!block || !hex) return false;
  const st = stOf(block);
  const t = typeof now === 'number' ? now : Date.now();
  st.warna = hex;
  setUbin(block, hex);
  if (st.additive) st.paksaHitamSampai = t + DISP_HITAM_PAKSA;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  mats.forEach((m) => { if (m) { m.userData = m.userData || {}; m.userData.paintColor = hex; } });
  return true;
}

/** Dipanggil tiap frame: mode Additive tanpa sumber ON -> hitam (setelah 1 detik). */
export function stepDisplay(THREE, block, on, now) {
  if (!block || !block.userData || !block.userData.isDisplay) return;
  const st = stOf(block);
  // ── ANTI-GESER (fase grid) ──────────────────────────────────────────
  // Pola grid dunia = k*pitch + fase.
  //  • Saat SCALE: tool menggeser block.position (mode 1 sisi = startPos +
  //    offset). Pergeseran itu adalah ARTEFAK scale -> DIBUANG PERMANEN,
  //    jangan dibekukan lalu disusulkan (itu yang membuat pola MELOMPAT untuk
  //    nilai koma besar seperti 2.3 / 4.7 / 6.8).
  //  • Saat blok DIGESER biasa (Move): pola ikut.
  if (block.position && st.uniforms && st.uniforms.uAnchor) {
    const sd = block.userData.__scaleDragStart;
    const pos = block.position;
    if (!st.__fase) st.__fase = { x: 0, y: 0, z: 0 };
    if (st.__posLalu) {
      if (!sd && !st.__habisScale) {
        st.__fase.x += pos.x - st.__posLalu.x;
        st.__fase.y += pos.y - st.__posLalu.y;
        st.__fase.z += pos.z - st.__posLalu.z;
      }
    }
    // satu frame setelah scale selesai: sinkronkan acuan TANPA menambah delta
    st.__habisScale = !!sd;
    st.__posLalu = { x: pos.x, y: pos.y, z: pos.z };
    st.uniforms.uAnchor.value.set(st.__fase.x, st.__fase.y, st.__fase.z);
  }
  if (!st.additive) return;
  const t = typeof now === 'number' ? now : Date.now();
  // kabel bisa putus tanpa terimaSinyalDisplay: hitung ulang dari daftar sumber
  if (st.sumberUrut) {
    const aktif = [...st.sumberUrut.values()].filter((v) => v.on && v.warna);
    if (aktif.length) {
      const hex = campurAditif(aktif.map((v) => v.warna));
      if (st.__addTampil !== hex) { st.__addTampil = hex; setUbin(block, hex); }
      return;
    }
  }
  st.__addTampil = null;
  if (t < st.paksaHitamSampai) return;      // cat masih dalam masa 1 detik
  setUbin(block, DISP_BLACK);
}

/**
 * Sinkronkan daftar sumber dengan keadaan NYATA (dipanggil tiap frame oleh app).
 * ⚠️ BUG TERUKUR 2026-12-13 ("dia mendeteksi sekali lalu tidak mau berubah"):
 * sumberUrut hanya diperbarui saat ada PANGGILAN sinyal. Kalau kabel/sumber
 * DIHAPUS, tidak ada panggilan "off" -> catatan ON basi -> mode Additive tetap
 * menyala. Sekarang daftar dibersihkan dan level tiap sumber dibaca ulang dari
 * keadaan sebenarnya, persis pola Gate yang membaca input live.
 * @param {function} levelSekarang fn(uuidSumber) -> boolean level NYATA saat ini
 */
export function sinkronSumberDisplay(THREE, block, levelSekarang, now) {
  if (!block || !block.userData || !block.userData.isDisplay) return;
  const st = stOf(block);
  if (!st.sumberUrut || typeof levelSekarang !== 'function') return;
  let berubah = false;
  for (const [kunci, v] of [...st.sumberUrut.entries()]) {
    const nyata = levelSekarang(kunci);
    if (nyata === undefined) {          // sumber sudah TIDAK ADA (kabel/sumber dihapus)
      st.sumberUrut.delete(kunci);
      berubah = true;
    } else if (!!nyata !== !!v.on) {    // level berubah tanpa panggilan
      v.on = !!nyata;
      berubah = true;
    }
  }
  if (berubah) stepDisplay(THREE, block, false, now);
}

export const DISP_BUILD_ID = 'display-fase2-shader';
