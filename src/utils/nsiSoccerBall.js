// nsiSoccerBall.js — NSI L3 #5 "Soccer Ball".
// PERINTAH PEMILIK (2026-12-15):
//  • NSI level 3, fungsinya "buat main bola".
//  • Dekati bola (mode avatar) -> muncul teks "tekan E untuk tendang".
//  • Tekan E -> bola TERKENDANG: LOMPAT, MEMANTUL, MENGGELINDING, lalu
//    BERHENTI SENDIRI (WAJIB ada pengereman - tanpa itu bola menggelinding
//    selamanya dan hilang jauh).
//  • Teks hanya muncul di MODE AVATAR. Di mode kamera tidak muncul, dan E
//    TIDAK BOLEH menendang sama sekali.
//
// Bentuk: bola sepak klasik (dodecahedron terpancung): 12 pentagon HITAM di
// atas bola PUTIH, flat-shaded, low-poly (hemat, sesuai syarat "jangan berat").

export const NSI_SOCCER_SLUG = 'soccer_ball';
export const NSI_SOCCER_NAME = 'Soccer Ball';
export const NSI_SOCCER_LABEL = 'Soccer Ball';

// 2x2x2 studs = 1x1x1 blok (1 blok = 2 studs) - sama dengan Glue.
// Nilai = bbox TERLIHAT bola (terukur ulang 0.998 setelah desain r2); ATURAN
// MUTLAK pemilik: hitbox = bentuk yang terlihat, bukan angka bulat tebakan.
// ⚠️ JEBAKAN: angka ini harus DIUKUR ULANG setiap geometri berubah - test
// test_nsi_hitbox langsung FAIL bila basi (terukur: 0.979 vs 0.998).
export const NSI_SOCCER_SIZE = [0.998, 0.998, 0.998];

// ── bentuk ───────────────────────────────────────────────────────────────
export const SOCCER_R = 0.5;            // radius bola (blok) = 1 blok penuh
const SOCCER_PUTIH = '#F5F5F1';
const SOCCER_HITAM = '#1A1A1E';
// Jahitan SAMA dengan pentagon (Claude r4: bingkai abu di sekitar pentagon
// muncul karena jahitan lebih terang dari pentagon).
const SOCCER_SEAM = '#141416';
// Lebar jahitan (satuan skor klasifikasi bidang sejati).
// Claude r4 (7/10): jahitan ±8-10% lebar heksagon = 3-4x garis referensi ->
// minta turun ~60% (target 2-3%). Antialias memakai fwidth (berbasis layar),
// jadi tebal konsisten dari sudut mana pun.
const SOCCER_SEAM_LEBAR = 0.004;

// ── fisika tendang (blok & detik; 1 blok = 2 studs) ────────────────────────
// Pemilik: harus LOMPAT, MEMANTUL, MENGGELINDING, lalu MENGEREM SENDIRI.
export const SOCCER_TENDANG_RANGE_BLOCK = 5;   // jarak E dianggap valid (minimal 5 blok)
export const SOCCER_LOMPAT = 5.2;               // kecepatan vertikal awal (blok/detik)
export const SOCCER_DORONG = 9.0;               // kecepatan horizontal awal (blok/detik)
export const SOCCER_GRAVITASI = 18.0;           // blok/detik^2
export const SOCCER_PANTUL = 0.55;              // koefisien pantul saat menyentuh tanah
export const SOCCER_GESEK_GULIR = 2.6;          // perlambatan saat menyentuh tanah (blok/detik^2)
export const SOCCER_GESEK_UDARA = 0.05;         // gesekan udara (kecil)
export const SOCCER_BERHENTI = 0.12;            // kecepatan di bawah ini = berhenti total
export const SOCCER_RADIUS_BLOK = SOCCER_R;     // radius untuk tabrakan lantai

// Prompt hanya boleh muncul dalam jarak ini dan HANYA di mode avatar.
export const SOCCER_PROMPT = 'tekan E untuk tendang';

/**
 * Geometri bola. Warna TIDAK dihitung per vertex (Claude r3: interpolasi
 * antar vertex membuat "bintang" di dalam pentagon dan jahitan heksagon hilang).
 * Geometri hanya membawa ARAH objek-space per vertex; klasifikasi panel dan
 * jahitan dihitung PER PIKEL di fragment shader (makeSoccerMaterials).
 *
 * ⚠️ PERFORMA (laporan pemilik 2026-12-15: "fps merah"): build 1 bola terukur
 * 18-156 ms karena geometri dibuat ulang tiap place/undo/redo. Geometri DASAR
 * kini dibuat SEKALI lalu di-cache; pemanggil berikutnya cukup clone() ringan.
 */
let _geoSoccerCache = null;
export function makeSoccerGeometry(THREE) {
  if (_geoSoccerCache) return _geoSoccerCache.clone();
  // Terukur di proyek ini: detail 5 = 720, 8 = 1620 segitiga.
  // PERFORMA: 8 dipertahankan untuk tepi panel mulus, tetapi geometri kini
  // dibagi (cache) - biaya build hanya sekali per sesi, bukan per bola.
  const geo = new THREE.IcosahedronGeometry(SOCCER_R, 8);
  const pos = geo.getAttribute('position');
  const outPos = [], outDir = [];
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const arah = v.clone().normalize();
    outPos.push(v.x, v.y, v.z);
    outDir.push(arah.x, arah.y, arah.z);
  }
  geo.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(outDir, 3));
  g.setAttribute('aArah', new THREE.Float32BufferAttribute(outDir, 3));
  g.computeBoundingBox();
  _geoSoccerCache = g;
  return g.clone();
}

/** 12 simpul icosahedron + 20 pusat muka (untuk shader). */
function panelIcosahedron(THREE) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const simpul = [];
  const tambahUnik = (v) => {
    v.normalize();
    if (!simpul.some((s) => s.distanceTo(v) < 1e-6)) simpul.push(v);
  };
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    tambahUnik(new THREE.Vector3(0, s1, s2 * phi));
    tambahUnik(new THREE.Vector3(s1, s2 * phi, 0));
    tambahUnik(new THREE.Vector3(s1 * phi, 0, s2));
  }
  let rusuk = Infinity;
  for (let i = 0; i < simpul.length; i++) {
    for (let j = i + 1; j < simpul.length; j++) rusuk = Math.min(rusuk, simpul[i].distanceTo(simpul[j]));
  }
  const bertetangga = (a, b) => Math.abs(a.distanceTo(b) - rusuk) < 1e-6;
  const pusat = simpul.map((v) => ({ arah: v, hitam: true }));
  for (let i = 0; i < simpul.length; i++) {
    for (let j = i + 1; j < simpul.length; j++) {
      if (!bertetangga(simpul[i], simpul[j])) continue;
      for (let k = j + 1; k < simpul.length; k++) {
        if (bertetangga(simpul[i], simpul[k]) && bertetangga(simpul[j], simpul[k])) {
          pusat.push({ arah: simpul[i].clone().add(simpul[j]).add(simpul[k]).normalize(), hitam: false });
        }
      }
    }
  }
  return pusat;
}

/**
 * Material bola: klasifikasi bidang sejati + jahitan dihitung per PIKEL
 * (arah objek-space sebagai varying). Ini meniru truncated icosahedron asli:
 * 12 pentagon hitam + 20 heksagon putih, garis tipis di SEMUA batas panel.
 */
export function makeSoccerMaterials(THREE) {
  const pusat = panelIcosahedron(THREE);
  const N_PANEL = pusat.length;               // 32
  const arrArah = [];                        // vec3 x 32
  const arrH = [];                          // float x 32 (1 = pentagon, 0 = heksagon)
  for (const c of pusat) {
    arrArah.push(c.arah.x, c.arah.y, c.arah.z);
    arrH.push(c.hitam ? 1 : 0);
  }
  return new THREE.ShaderMaterial({
    uniforms: {
      uArah: { value: arrArah },
      uH: { value: arrH },
      uN: { value: N_PANEL },
      uPutih: { value: new THREE.Color(SOCCER_PUTIH) },
      uHitam: { value: new THREE.Color(SOCCER_HITAM) },
      uSeam: { value: new THREE.Color(SOCCER_SEAM) },
      uSeamW: { value: SOCCER_SEAM_LEBAR },
      uHPent: { value: 2.327 },
      uHHeks: { value: 2.267 },
      uInvPent: { value: 1 / 2.327 },
      uInvHeks: { value: 1 / 2.267 },
    },
    vertexShader: `
      attribute vec3 aArah;
      varying vec3 vArah;
      void main() {
        vArah = aArah;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uArah[96];
      uniform float uH[32];
      uniform int uN;
      uniform vec3 uPutih, uHitam, uSeam;
      uniform float uSeamW, uHPent, uHHeks, uInvPent, uInvHeks;
      varying vec3 vArah;
      void main() {
        vec3 p = normalize(vArah);
        float s1 = -1e9, s2 = -1e9, p1Hitam = 0.0;
        for (int i = 0; i < 32; i++) {
          if (i >= uN) break;
          // KINERJA (laporan pemilik: FPS merah): vektor panel sudah NORMAL
          // (dinormalisasi sekali di JS), jadi JANGAN normalize per piksel
          // per panel. Pembagian diganti PERKALIAN timbal-balik.
          vec3 c = vec3(uArah[i*3], uArah[i*3+1], uArah[i*3+2]);
          float hitam = uH[i];
          float s = dot(p, c) * (hitam > 0.5 ? uInvPent : uInvHeks);
          if (s > s1) { s2 = s1; s1 = s; p1Hitam = hitam; }
          else if (s > s2) { s2 = s; }
        }
        vec3 base = p1Hitam > 0.5 ? uHitam : uPutih;
        // ANTIALIAS BERBASIS LAYAR (Claude r4): lebar jahitan dalam satuan skor,
        // tapi tepinya dihaluskan sesuai lebar piksel nyata (fwidth).
        float d = s1 - s2;
        float aa = fwidth(d);
        float seam = 1.0 - smoothstep(uSeamW - aa, uSeamW + aa, d);
        vec3 col = mix(base, uSeam, seam);
        // gradasi pencahayaan lembut (terang dari atas-depan)
        float cahaya = 0.90 + 0.10 * max(0.0, p.y * 0.7 + p.z * 0.3 + 0.2);
        gl_FragColor = vec4(col * cahaya, 1.0);
      }
    `,
    toneMapped: false,
    fog: false,
  });
}

const stOf = (block) => {
  if (!block.userData.sb) {
    block.userData.sb = {
      lompat: 0, vy: 0, vx: 0, vz: 0, diam: 0, aktif: false,
      prompt: null,
    };
  }
  return block.userData.sb;
};

/**
 * PERSIAPKAN keadaan bola pada blok (dipanggil sekali saat blok dibuat).
 * Tidak menyentuh prompt DOM (itu tugas app).
 */
export function attachSoccerBall(THREE, block) {
  if (!block || !block.userData) return null;
  block.userData.isSoccerBall = true;
  // ATURAN MUTLAK PEMILIK (2026-12-15): hitbox = bentuk TERLIHAT.
  // Bola tidak punya bagian menonjol di luar mesh utama, jadi hitbox = bbox
  // terlihat bola itu sendiri (dicatat eksplisit supaya aturan level 3 terpenuhi).
  if (!block.userData.__hitboxSize) block.userData.__hitboxSize = NSI_SOCCER_SIZE.slice();
  const st = stOf(block);
  st.THREE = THREE;
  return st;
}

/**
 * TENDANG bola. aturan pemilik: HANYA boleh di MODE AVATAR.
 * PERINTAH PEMILIK (2026-12-15): "kalau user tendang maka dia akan dicabut
 * anchornya" - bola yang ditendang OTOMATIS unanchor (bila masih anchored),
 * lalu melompat & menggelinding. User tetap bisa meng-anchor bola bila mau
 * (anchor kembali = bola diam).
 * @param {boolean} modeAvatar true bila user sedang memakai mode avatar
 * @returns {boolean} true bila tendangan diterima
 */
export function tendangBola(THREE, block, modeAvatar, arahKamera = null) {
  if (!block || !block.userData || !block.userData.isSoccerBall) return false;
  // ATURAN MUTLAK: mode kamera TIDAK diizinkan menendang.
  if (!modeAvatar) return false;
  const st = stOf(block);
  // Menendang = mencabut anchor (bila masih anchored).
  if (block.userData.anchored !== false) {
    block.userData.anchored = false;
    try { if (typeof block.userData.__wake === 'function') block.userData.__wake(block); } catch (e) {}
  }
  st.aktif = true;
  st.vy = SOCCER_LOMPAT;                       // LOMPAT dulu
  let dx = 0, dz = 1;
  if (arahKamera) {
    dx = arahKamera.x || 0; dz = arahKamera.z || 0;
    const len = Math.hypot(dx, dz);
    if (len > 1e-6) { dx /= len; dz /= len; } else { dx = 0; dz = 1; }
  }
  st.vx = dx * SOCCER_DORONG;                  // dorong ke arah hadap
  st.vz = dz * SOCCER_DORONG;
  st.diam = 0;
  return true;
}

/**
 * LANGKAH fisika bola setiap frame (dipanggil app). Mengerjakan seluruh siklus:
 * lompat -> memantul -> menggelinding -> MENGEREM -> berhenti.
 * @returns {boolean} true bila masih bergerak
 */
export function stepSoccerBall(THREE, block, dt) {
  if (!block || !block.userData || !block.userData.isSoccerBall) return false;
  const st = stOf(block);
  if (!st.aktif) return false;
  const d = Math.min(Math.max(dt || 0, 0), 0.05);
  const pos = block.position;
  const radius = SOCCER_R;
  const diUdara = pos.y > radius + 1e-3;

  // gravitasi
  st.vy -= SOCCER_GRAVITASI * d;
  pos.x += st.vx * d;
  pos.y += st.vy * d;
  pos.z += st.vz * d;

  // lantai
  if (pos.y < radius) {
    pos.y = radius;
    if (st.vy < 0) {
      // MEMANTUL (hilang tenaga tiap pantul)
      st.vy = -st.vy * SOCCER_PANTUL;
      if (st.vy < 0.6) st.vy = 0;             // pantulan kecil berhenti
    }
  }
  const menyentuhTanah = pos.y <= radius + 1e-3;
  // MENGGELINDING lalu MENGEREM (gesekan gulir kuat di tanah)
  const gesek = menyentuhTanah ? SOCCER_GESEK_GULIR : SOCCER_GESEK_UDARA;
  const kecepatan = Math.hypot(st.vx, st.vz);
  if (kecepatan > 1e-6) {
    const baru = Math.max(0, kecepatan - gesek * d);
    st.vx *= baru / kecepatan;
    st.vz *= baru / kecepatan;
  }
  // berputar mengikuti arah gelinding (visual)
  if (menyentuhTanah && kecepatan > 1e-6 && block.rotation) {
    const sumbu = new THREE.Vector3(st.vz, 0, -st.vx).normalize();
    const spin = (kecepatan * d) / radius;
    block.rotateOnWorldAxis(sumbu, spin);
  }
  // MENGEREM sampai BERHENTI TOTAL (tanpa ini bola menggelinding selamanya)
  const sisa = Math.hypot(st.vx, st.vz);
  if (menyentuhTanah && sisa < SOCCER_BERHENTI && Math.abs(st.vy) < 1e-3) {
    st.vx = 0; st.vz = 0; st.vy = 0;
    st.aktif = false;
    return false;
  }
  // pengaman: jangan sampai hilang jauh dari dunia
  if (pos.y < -50) { st.aktif = false; return false; }
  return true;
}

/** Apakah bola sedang bergerak (dipakai app untuk memutuskan langkah). */
export function soccerAktif(block) {
  return !!(block && block.userData && block.userData.sb && block.userData.sb.aktif);
}
