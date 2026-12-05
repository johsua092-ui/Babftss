/**
 * deleteWireframe.js — Outline painted-frame KETEBALAN KONSTAN DUNIA (v4).
 *
 * KOREKSI USER (2026-09-12): "outline oranye MELAR ikutan panjang saat
 * block di-scale" — v3 pakai fraksi UV tetap (13%): band = 13% dari sisi
 * yang memanjang = makin tebal saat block panjang. SALAH. Yang diminta:
 * tebal outline KONSTAN di sisi, berapa pun block di-scale.
 *
 * FIX v4: band dihitung di RUANG DUNIA, bukan fraksi UV. Vertex shader
 * meng-extract scale dunia block dari modelMatrix (decompose kolom),
 * fragment membandingkan JARAK LOKAL pixel ke tepi unit box dengan
 * uFrameWorld / scaleAxis → band dunia konstan (0.045 unit) di semua
 * sisi, semua ukuran, semua scale.
 *
 * Struktur v3 dipertahankan: shell box child block (scale menyesuaikan
 * bounding box LOCAL geometry), shader band tepi + discard tengah,
 * polygonOffset anti z-fight, material cache per warna, idempoten
 * userData.__deleteOutline, dispose menyapu cache.
 */

import * as THREE from 'three';

// Ketebalan band outline dalam UNIT DUNIA (konstan — tidak melar).
// 0.13 = 13% wajah block standar 1×1×1 — persis tampilan v3 yang sudah
// disetujui user (verifikasi ganda vision 5/5); sebagai band DUNIA ia
// tetap 0.13 unit di block 4x panjang (tidak ikut melar).
export const FRAME_WORLD_WIDTH = 0.13;

// bab 312 + 314: Sensor Block punya rangka 12 rusuk tepat di tepi kubus (tebal
// dunia 0,04). Pita outline alat yang menempel di tepi MENUTUP rusuk itu —
// terukur di app (pointer asli; detektor rangka ketat, 108 titik di 12 rusuk):
// bebas 108/108 → hover Property 24/108, terpilih 47/108.
// Perintah pemilik: rangka "tetap ada terus", dan garis outline wajib DI LUAR
// Sensor ("bukan di dalamnya") — patch 312 yang menggeser pita ke dalam
// DITOLAK pemilik dan diganti ini.
// Untuk Sensor, kotak pita (shell) diperbesar KELUAR sejauh lebar pitanya
// (unit DUNIA, konstan — tidak ikut skala) sehingga pita menempati
// [tepi kubus .. tepi kubus + lebar], lalu fragment pita yang garis pandangnya
// melintasi kubus Sensor (di depan ATAU di belakang) dibuang → pita hanya
// terlihat di luar Sensor. Block biasa: uOutside = 0 (rumus lama persis).
// bab 316: Sensor INVISIBLE (transparencyPct 100, aturan 313) tidak punya rangka
// yang perlu dilindungi → outline-nya sama persis dengan block biasa (pita di tepi
// kubus → tampak seperti kubus, seperti wooden block invisible yang diklik).
// Perintah pemilik setelah membandingkan keduanya: cangkang luar berlubang "aneh".
function _sensorHug(block) {
  return !!(block && block.userData && block.userData.isSensor && block.userData.transparencyPct !== 100);
}

function _outlineOutside(block, frameWidth) {
  return _sensorHug(block) ? frameWidth : 0;
}

/** Audit/tes: perbesaran keluar & lebar pita (unit dunia) sebuah handle outline. */
export function outlineBandWorld(handle) {
  const u = handle && handle.line && handle.line.material && handle.line.material.uniforms;
  if (!u) return { outside: 0, width: 0 };
  return { outside: u.uOutside ? u.uOutside.value : 0, width: u.uFrameWorld.value };
}

/** Kembar rumus shader (fragment): apakah garis pandang kamera→piksel pita
 *  melintasi kubus Sensor [-0.5, 0.5]^3 di ruang lokal unit box? Dipakai tes
 *  sebagai acuan; bukti sebenarnya = piksel di app. */
export function rayCrossesSensorBox(camLocal, fragLocal) {
  const c = [camLocal.x, camLocal.y, camLocal.z];
  const f = [fragLocal.x, fragLocal.y, fragLocal.z];
  let tEnter = -Infinity, tExit = Infinity;
  for (let k = 0; k < 3; k++) {
    const d = f[k] - c[k];
    const inv = 1 / (d === 0 ? 1e-8 : d);
    const ta = (-0.5 - c[k]) * inv, tb = (0.5 - c[k]) * inv;
    tEnter = Math.max(tEnter, Math.min(ta, tb));
    tExit = Math.min(tExit, Math.max(ta, tb));
  }
  // hanya garis pandang yang BENAR-BENAR menembus (chord > epsilon); menyinggung tidak.
  return tExit > tEnter + 1e-4 && tExit > 0.0;
}

/** Kembar rumus vertex shader (bab 315): titik cangkang Sensor = proyeksi vertex
 *  ke kotak Sensor [-0,5, 0,5]^3, lalu didorong keluar sejauh radius (lokal) di
 *  arah bebas — kubus Sensor "dibalut bola" → jarak ke Sensor rata di semua sisi. */
export function sensorShellPoint(position, radiusLocal) {
  const inner = new THREE.Vector3(
    Math.max(-0.5, Math.min(0.5, position.x)),
    Math.max(-0.5, Math.min(0.5, position.y)),
    Math.max(-0.5, Math.min(0.5, position.z)),
  );
  const dir = new THREE.Vector3(
    (position.x - inner.x) / radiusLocal.x,
    (position.y - inner.y) / radiusLocal.y,
    (position.z - inner.z) / radiusLocal.z,
  );
  if (dir.lengthSq() < 1e-12) return inner;
  dir.normalize();
  return new THREE.Vector3(
    inner.x + radiusLocal.x * dir.x,
    inner.y + radiusLocal.y * dir.y,
    inner.z + radiusLocal.z * dir.z,
  );
}

// bab 315: geometri cangkang Sensor. Kotak bersubdivisi yang koordinatnya ditebar
// memuai (Chebyshev: padat di dekat tepi/pojok) supaya pembulatan tepi mulus dengan
// sedikit segitiga; setengah-ukuran = 0,5 + lebar pita terlebar. Radius akhir
// ditentukan di vertex shader (lebar peta masing-masing), unit dunia.
const SENSOR_SHELL_SEGMENTS = 32;
let sensorShellGeo = null;
function getSensorShellGeometry() {
  if (sensorShellGeo) return sensorShellGeo;
  const half = 0.5 + FRAME_WORLD_WIDTH;
  const geo = new THREE.BoxGeometry(1, 1, 1, SENSOR_SHELL_SEGMENTS, SENSOR_SHELL_SEGMENTS, SENSOR_SHELL_SEGMENTS);
  const pos = geo.getAttribute('position');
  const spread = (c) => -Math.cos(Math.PI * (c + 0.5)) * half;   // -0,5..0,5 serata → padat di tepi
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, spread(pos.getX(i)), spread(pos.getY(i)), spread(pos.getZ(i)));
  }
  pos.needsUpdate = true;
  geo.userData.sensorShell = true;
  sensorShellGeo = geo;
  return geo;
}

let sharedGeo = null;
const matCache = new Map();

function getSharedGeometry() {
  if (!sharedGeo) {
    sharedGeo = new THREE.BoxGeometry(1, 1, 1);
  }
  return sharedGeo;
}

/** bab 315: Sensor (yang terlihat) memakai geometri cangkang (bersubdivisi),
 *  block biasa & Sensor invisible: unit box. */
function _shellGeometry(block) {
  return _sensorHug(block) ? getSensorShellGeometry() : getSharedGeometry();
}

const FRAME_VERT = /* glsl */ `
  uniform float uOutside;
  varying vec3 vLocalPos;
  varying vec3 vSurfPos;
  varying vec3 vWorldScale;
  varying vec3 vCamLocal;
  void main() {
    vLocalPos = position;
    // Extract world scale dari modelMatrix (panjang kolom = scale per sumbu)
    vec3 c0 = modelMatrix[0].xyz, c1 = modelMatrix[1].xyz, c2 = modelMatrix[2].xyz;
    vWorldScale = vec3(length(c0), length(c1), length(c2));
    // bab 314/315: Sensor → cangkang di LUAR Sensor sejauh uOutside (unit dunia,
    // tidak ikut skala): vertex diproyeksikan ke kotak Sensor lalu didorong keluar
    // sejaujut radius di arah bebas (kembar: sensorShellPoint). Kotak Sensor
    // "dibalut bola" → jarak rata di semua sisi ("tepat menyelimuti").
    vec3 p = position;
    if (uOutside > 0.0) {
      vec3 r = uOutside / vWorldScale;
      vec3 inner = clamp(position, vec3(-0.5), vec3(0.5));
      vec3 d = (position - inner) / r;
      p = inner + r * normalize(d);
    }
    vSurfPos = p;   // posisi SEBENARNYA permukaan shell (unit box asli) — acuan garis pandang
    // Kamera di ruang lokal unit box (modelMatrix = rotasi×skala + translasi).
    vec3 rel = cameraPosition - modelMatrix[3].xyz;
    vCamLocal = vec3(dot(rel, c0) / dot(c0, c0), dot(rel, c1) / dot(c1, c1), dot(rel, c2) / dot(c2, c2));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const FRAME_FRAG = /* glsl */ `
  uniform float uFrameWorld;
  uniform float uOutside;
  uniform vec3 uColor;
  varying vec3 vLocalPos;
  varying vec3 vSurfPos;
  varying vec3 vWorldScale;
  varying vec3 vCamLocal;
  void main() {
    // bab 314/315: buang bagian cangkang yang garis pandang kamera↔piksel BENAR-BENAR
    // menembus kubus Sensor [-0.5, 0.5]^3 (menimpa Sensor; singgungan tidak dihitung)
    // → cangkang hanya tampak DI LUAR Sensor, menempel rapi di tepinya.
    if (uOutside > 0.0) {
      vec3 rd = vSurfPos - vCamLocal;
      rd += (vec3(1.0) - abs(sign(rd))) * 1e-8;          // hindari pembagian nol
      vec3 inv = 1.0 / rd;
      vec3 ta = (vec3(-0.5) - vCamLocal) * inv;
      vec3 tb = (vec3(0.5) - vCamLocal) * inv;
      vec3 tmin = min(ta, tb), tmax = max(ta, tb);
      float tEnter = max(max(tmin.x, tmin.y), tmin.z);
      float tExit = min(min(tmax.x, tmax.y), tmax.z);
      if (tExit > tEnter + 1e-4 && tExit > 0.0) discard;
      gl_FragColor = vec4(uColor, 1.0);   // cangkang Sensor: seluruh permukaan = garis outline
      return;
    }
    // Posisi lokal unit box: -0.5..+0.5. Jarak ke tepi per sumbu:
    // distToEdge.x = 0.5 - |vLocalPos.x| (di wajah manapun).
    // Band dunia konstan: pixel di-dalam band jika jarak lokal ke tepi
    // < uFrameWorld / scaleAxis (band dunia dibagi scale = band lokal).
    // Pixel wajah hanya 2 sumbu relevan; sumbu wajah (normal) punya
    // |pos| ~ 0.5 → jaraknya 0 → selalu band = BENAR (seluruh wajah
    // tepi wajah adalah band jika wajah itu sendiri tepi? TIDAK —
    // wajah unit box: sumbu normal kontribusi 0.5, dua sumbu lain bervariasi.
    // Band wajah = TEPI wajah (2 sumbu non-normal dekat 0.5).
    // Cara benar: band jika ADA satu sumbu non-normal dengan
    // 0.5 - |pos_axis| < halfBand_axis. Sumbu normal otomatis tak kena
    // karena |pos_normal| = 0.5 → 0.5 - 0.5 = 0 < halfBand → IKUT band?!
    // Itu akan mengecat SELURUH wajah. Fix: pakai jarak ke tepi wajah
    // berbasis koordinat 2D wajah — tapi lebih sederhana: hitung untuk
    // TIAP sumbu jarak Dunia = (0.5 - |pos|) * scale, band jika
    // min over non-normal axes < uFrameWorld. Normal axis dideteksi via
    // pos terbesar absolut == 0.5 (wajah unit box).
    vec3 distLocal = vec3(0.5) - abs(vLocalPos);          // jarak lokal ke tepi per sumbu
    // bab 314: kotak Sensor diperbesar → jarak dunia ke tepi KOTAK BESAR
    // = (0.5-|pos|) * (ukuran asli + 2*perbesaran). uOutside = 0 → rumus lama.
    vec3 distWorld = distLocal * (vWorldScale + 2.0 * uOutside);   // jarak dunia
    // Sumbu wajah (normal): |pos| == 0.5 → distLocal ~ 0 → distWorld ~ 0.
    // Wajah X: pixel di tengah wajah punya pos.y/z bervariasi, distWorld.y/z
    // menentukan band. distWorld.x ~ 0 selalu — MAKSUDNYA wajah ini sendiri
    // adalah "tepi" di sumbu X → seluruh wajah X adalah kandidat band hanya
    // jika distWorld.y ATAU distWorld.z juga kecil (dekat rusuk).
    // Band = pixel dekat RUSUK (2 sumbu sekaligus ~0) ATAU dekat tepi
    // wajah (1 sumbu non-normal ~0). Sederhana & benar: band jika
    // KEDUA-duanya: minimal 1 sumbu distWorld < uFrameWorld (rusuk/wajah)
    // DAN pixel di wajah terluar... — pendekatan UV-style yang terbukti:
    // tiap wajah unit box UV-nya 0..1 di 2 sumbu non-normal.
    // Konversi posisi lokal → "uv wajah": pilih 2 sumbu non-normal
    // (dua distWorld TERBESAR = non-normal; terkecil = normal).
    float d1 = distWorld.x, d2 = distWorld.y, d3 = distWorld.z;
    // urutkan ascending: terkecil = sumbu normal
    float m12 = min(d1, d2), mx12 = max(d1, d2);
    float m3 = min(d3, mx12), mx3 = max(d3, mx12);
    float smallest = min(m12, m3);          // sumbu normal (wajah)
    float middle = (m12 < m3) ? min(mx12, m3) : min(m12, mx12); // non-normal terdepat tepi
    float largest = max(mx12, mx3);         // non-normal jauh dari tepi
    // Band dunia konstan: band jika middle < uFrameWorld (dekat rusuk
    // wajah) — sumbu normal (smallest) diabaikan, sumbu jauh diabaikan.
    // middle mencakup KEDUA tepi wajah (dekat 0.5+ dan 0.5-): benar.
    if (middle < uFrameWorld) {
      gl_FragColor = vec4(uColor, 1.0);
    } else {
      discard;
    }
  }
`;

function getMaterial(hexColor, outside = 0) {
  // Normalisasi ke key string
  const key = (hexColor instanceof THREE.Color) ? '#' + hexColor.getHexString()
    : typeof hexColor === 'number' ? '#' + new THREE.Color(hexColor).getHexString()
    : String(hexColor);
  // bab 312/314: material Sensor (pita di luar) wajib cache terpisah dari block biasa.
  const ck = outside > 0 ? key + '|o' + outside : key;
  if (!matCache.has(ck)) {
    let color;
    if (typeof hexColor === 'number') color = new THREE.Color(hexColor);
    else color = new THREE.Color(key);
    matCache.set(ck, new THREE.ShaderMaterial({
      uniforms: {
        uFrameWorld: { value: FRAME_WORLD_WIDTH },
        uOutside: { value: outside },
        uColor: { value: color },
      },
      vertexShader: FRAME_VERT,
      fragmentShader: FRAME_FRAG,
      transparent: false,
      depthTest: true,
      depthWrite: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
  }
  return matCache.get(ck);
}

/**
 * Pasang bingkai painted-frame (tebal konstan dunia) pada block.
 * Dipakai: delete (merah #FF0A0A HDR), paint (putih/warna user),
 * scale hover (oranye #f59e0b). Idempoten via userData.__deleteOutline.
 */
export function attachPaintedFrame(block, hexColor) {
  if (!block) return null;
  if (block.userData.__deleteOutline) return block.userData.__deleteOutline;
  const shell = new THREE.Mesh(_shellGeometry(block), getMaterial(hexColor, _outlineOutside(block, FRAME_WORLD_WIDTH)));
  // Ukuran shell = bounding box LOCAL geometry block (unit box standar
  // untuk kubus library; mesh import GLB menyesuaikan bbox lokalnya).
  try {
    block.geometry.computeBoundingBox();
    const bb = block.geometry.boundingBox;
    const sx = (bb.max.x - bb.min.x) || 1;
    const sy = (bb.max.y - bb.min.y) || 1;
    const sz = (bb.max.z - bb.min.z) || 1;
    shell.scale.set(sx, sy, sz);
    shell.position.set(
      (bb.max.x + bb.min.x) / 2,
      (bb.max.y + bb.min.y) / 2,
      (bb.max.z + bb.min.z) / 2,
    );
  } catch (e) { /* geometry aneh → fallback scale 1 */ }
  block.add(shell);
  shell.raycast = () => {};
  // bab 314: kotak pita Sensor diperbesar di shader (bola pembatas geometri tidak
  // mencakupnya) → jangan ikut frustum culling, supaya pita tidak terpotong di tepi layar.
  shell.frustumCulled = !(block.userData && block.userData.isSensor);
  shell.renderOrder = 2;
  const handle = { line: shell, hexColor };
  block.userData.__deleteOutline = handle;
  return handle;
}

/** bab 316: setelah Sensor berubah terlihat ↔ invisible, pasang ulang outline yang
 *  sedang terpasang supaya bentuknya mengikuti (cangkang ↔ pita tepi kubus).
 *  Warna & lebar pita diambil dari handle lama. Mengembalikan jumlah yang dipasang ulang. */
export function refitSensorOutlines(block) {
  const ud = block && block.userData;
  if (!ud || !ud.isSensor) return 0;
  let n = 0;
  if (ud.__propHoverOutline && ud.__propHoverOutline.hexColor) {
    const hex = ud.__propHoverOutline.hexColor;
    detachToolHoverOutline(block); attachToolHoverOutline(block, hex); n++;
  }
  if (ud.__toolSelOutline && ud.__toolSelOutline.hexColor) {
    const hex = ud.__toolSelOutline.hexColor;
    detachToolSelectOutline(block); attachToolSelectOutline(block, hex); n++;
  }
  if (ud.__deleteOutline && ud.__deleteOutline.hexColor) {
    const hex = ud.__deleteOutline.hexColor;
    detachDeleteWireframe(block); attachPaintedFrame(block, hex); n++;
  }
  return n;
}

/** bab 316: dipanggil tiap frame untuk Sensor. Bila Sensor baru saja berubah
 *  terlihat ↔ invisible (transparencyPct), outline yang sedang terpasang dipasang
 *  ulang supaya bentuknya mengikuti. `setSensorTransparency` sudah menerapkan
 *  transparansinya sendiri, jadi perubahan mode WAJIB dilacak di sini — jangan
 *  mengandalkan nilai balik syncSensorTransparency (terbukti terlambat di app:
 *  Sensor invisible masih bergaris cangkang, Sensor terlihat masih bergaris kubus).
 *  Mengembalikan true bila ada outline yang dipasang ulang. */
export function syncSensorOutlineMode(block) {
  const ud = block && block.userData;
  if (!ud || !ud.isSensor) return false;
  const mode = ud.transparencyPct === 100 ? 'tepi-kubus' : 'cangkang';
  if (ud.__outlineMode === undefined) { ud.__outlineMode = mode; return false; }
  if (ud.__outlineMode === mode) return false;
  ud.__outlineMode = mode;
  return refitSensorOutlines(block) > 0;
}

/** Wrapper delete — merah darah HDR (perilaku lama tidak berubah). */
export function attachDeleteWireframe(block) {
  return attachPaintedFrame(block, new THREE.Color(0xff0a0a).multiplyScalar(4));
}

/**
 * ── OUTLINE PROPERTY (fitur baru 2026-09-20) ──
 * Dua varian bingkai yang bisa HIDUP BERSAMAAN di satu block (slot terpisah):
 *   1. HOVER  (__propHoverOutline) — tebal 0.13 (sama seperti scale), warna
 *      "hijau tua terang" #12B34A. Muncul saat kursor di atas block; hilang
 *      saat kursor menjauh (kecuali block itu sedang terpilih).
 *   2. PERSIST (__propSelOutline) — TIPIS (0.045), warna SAMA. Menetap selama
 *      block terpilih (klik dengan tool property); lepas saat di-unselect.
 *
 * KENAPA DUA SLOT: pemilih (persist) & hover harus tampil BERSAMAAN pada block
 * yang sama (mis. block terpilih lalu kursor mendekat → tetap tipis, bukan
 * berubah jadi tebal). Slot tunggal (__deleteOutline) akan saling menimpa.
 *
 * TERUKUR (kenapa konstanta, bukan properti uniform): ShaderMaterial di-cache
 * PER WARNA (matCache) → material di-share antar block. Mengubah
 * material.uniforms.uFrameWorld.value akan mengubah SEMUA block dengan warna itu.
 * Solusi: buat material BERKAS PER KETEBALAN (key cache "warna|tebal") supaya
 * masing-masing ketebalan punya uniform sendiri (pola warisan #28: material
 * yang perlu beda properti WAJIB dipisah, bukan diubah runtime).
 */
export const TOOL_SEL_WIDTH = 0.045;   // tipis (block terpilih)
export const PROP_COLOR = '#12B34A';   // hijau property (1 orang luar)

function getMaterialWidth(hexColor, frameWidth, outside = 0) {
  const key = (hexColor instanceof THREE.Color) ? '#' + hexColor.getHexString()
    : typeof hexColor === 'number' ? '#' + new THREE.Color(hexColor).getHexString()
    : String(hexColor);
  const ck = key + '|' + frameWidth + (outside > 0 ? '|o' + outside : '');
  if (!matCache.has(ck)) {
    let color;
    if (typeof hexColor === 'number') color = new THREE.Color(hexColor);
    else color = new THREE.Color(key);
    matCache.set(ck, new THREE.ShaderMaterial({
      uniforms: {
        uFrameWorld: { value: frameWidth },
        uOutside: { value: outside },
        uColor: { value: color },
      },
      vertexShader: FRAME_VERT,
      fragmentShader: FRAME_FRAG,
      transparent: false,
      depthTest: true,
      depthWrite: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
  }
  return matCache.get(ck);
}

/** Pasang bingkai dengan slot + ketebalan tertentu (idempoten per slot). */
function attachFrameSlot(block, slot, hexColor, frameWidth) {
  if (!block) return null;
  if (!block.userData) block.userData = {};
  if (block.userData[slot]) return block.userData[slot];
  const shell = new THREE.Mesh(_shellGeometry(block), getMaterialWidth(hexColor, frameWidth, _outlineOutside(block, frameWidth)));
  try {
    block.geometry.computeBoundingBox();
    const bb = block.geometry.boundingBox;
    const sx = (bb.max.x - bb.min.x) || 1;
    const sy = (bb.max.y - bb.min.y) || 1;
    const sz = (bb.max.z - bb.min.z) || 1;
    shell.scale.set(sx, sy, sz);
    shell.position.set(
      (bb.max.x + bb.min.x) / 2,
      (bb.max.y + bb.min.y) / 2,
      (bb.max.z + bb.min.z) / 2,
    );
  } catch (e) { /* geometry aneh → fallback scale 1 */ }
  block.add(shell);
  shell.raycast = () => {};
  // bab 314: kotak pita Sensor diperbesar di shader (bola pembatas geometri tidak
  // mencakupnya) → jangan ikut frustum culling, supaya pita tidak terpotong di tepi layar.
  shell.frustumCulled = !(block.userData && block.userData.isSensor);
  shell.renderOrder = 2;
  const handle = { line: shell, hexColor };
  block.userData[slot] = handle;
  return handle;
}

/** Lepas bingkai dari slot tertentu (idempoten). */
function detachFrameSlot(block, slot) {
  if (!block || !block.userData) return;
  const handle = block.userData[slot];
  if (!handle) return;
  try { if (handle.line.parent) handle.line.parent.remove(handle.line); } catch (e) { /* disposed */ }
  delete block.userData[slot];
}

const __toolHoverColor = new Map();   // block -> hex warna hover terpasang

/** Outline HOVER (tebal) generik — warna mengikuti tool. */
export function attachToolHoverOutline(block, hexColor) {
  if (!block || !hexColor) return null;
  if (block.userData && block.userData.__propHoverOutline
      && __toolHoverColor.get(block) === hexColor) {
    return block.userData.__propHoverOutline;         // idempoten (warna sama)
  }
  detachToolHoverOutline(block);                      // ganti warna = pasang ulang
  const h = attachFrameSlot(block, '__propHoverOutline', hexColor, FRAME_WORLD_WIDTH);
  __toolHoverColor.set(block, hexColor);
  return h;
}

export function detachToolHoverOutline(block) {
  if (!block) return;
  detachFrameSlot(block, '__propHoverOutline');
  __toolHoverColor.delete(block);
}

/** Kompatibilitas nama lama (property saja). */
export function attachPropertyHoverOutline(block) {
  return attachToolHoverOutline(block, PROP_COLOR);
}
export function detachPropertyHoverOutline(block) {
  detachToolHoverOutline(block);
}

/**
 * ── OUTLINE TIPIS "TERPILIH" (generik, 2026-09-20) ──
 * ATURAN USER: outline TIPIS (menetap saat block terpilih) HANYA berhak dimiliki
 * oleh 6 tool: move · rotate · scale · clone · mirror (keluarga gizmo) + property
 * (1 orang luar). Tool LAIN (delete/paint/dll) → hanya highlight, TANPA garis.
 *
 * Warna mengikuti tool (satu sumber kebenaran: MARQUEE_COLOR_BY_TOOL di
 * marqueeSelect.js) — move #0044E0 · rotate #32CD32 · scale #EFBF04 ·
 * clone #0096FF · mirror #9D00FF · property #12B34A.
 *
 * Hanya SATU outline terpilih per block (`__toolSelOutline`). Ganti tool =
 * detach dulu (warna tool baru), supaya tidak ada garis tertinggal.
 */
const __toolSelColor = new Map();   // block -> hex warna terpasang (deteksi ganti)

export function attachToolSelectOutline(block, hexColor) {
  if (!block || !hexColor) return null;
  if (block.userData && block.userData.__toolSelOutline
      && __toolSelColor.get(block) === hexColor) {
    return block.userData.__toolSelOutline;          // idempoten (warna sama)
  }
  detachToolSelectOutline(block);                    // ganti warna = pasang ulang
  const h = attachFrameSlot(block, '__toolSelOutline', hexColor, TOOL_SEL_WIDTH);
  __toolSelColor.set(block, hexColor);
  return h;
}

export function detachToolSelectOutline(block) {
  if (!block) return;
  detachFrameSlot(block, '__toolSelOutline');
  __toolSelColor.delete(block);
}

/** Lepas SEMUA outline (hover + terpilih) — dipakai saat block dihapus. */
export function detachAllToolOutlines(block) {
  detachToolHoverOutline(block);
  detachToolSelectOutline(block);
}

/**
 * Warna outline TIPIS per tool — hanya 6 tool yang berhak (aturan user).
 * @returns {string|null} hex warna, atau null kalau tool TIDAK berhak.
 */
export function toolOutlineColor(tool) {
  return TOOL_OUTLINE_COLORS[tool] || null;
}

export const TOOL_OUTLINE_COLORS = {
  move:    '#0044E0',   // biru tua vivid (khas move)
  rotate:  '#32CD32',   // hijau muda (khas rotate)
  scale:   '#EFBF04',   // kuning emas (khas scale)
  clone:   '#0096FF',   // biru langit (khas clone)
  mirror:  '#9D00FF',   // ungu (khas mirror)
  property:'#12B34A',   // hijau property (1 orang luar)
};

/**
 * Lepas bingkai dari block (idempoten + aman untuk block sudah dispose).
 */
export function detachDeleteWireframe(block) {
  if (!block) return;
  const handle = block.userData && block.userData.__deleteOutline;
  if (!handle) return;
  try {
    if (handle.line.parent) handle.line.parent.remove(handle.line);
    // geometry & material SHARED — jangan dispose per-block.
  } catch (e) { /* block mungkin sudah di-dispose */ }
  delete block.userData.__deleteOutline;
}

/**
 * Kompatibilitas API lama (simulator memanggil ini di handleResize).
 * Shader scale-aware tidak butuh resolution — no-op.
 */
export function setDeleteWireframeResolution(_width, _height) { /* no-op */ }

/**
 * Dispose resource shared — dipanggil di cleanup unmount scene.
 */
export function disposeDeleteWireframeMaterial() {
  for (const mat of matCache.values()) {
    try { mat.dispose(); } catch (e) { /* sudah disposed */ }
  }
  matCache.clear();
  if (sharedGeo) { try { sharedGeo.dispose(); } catch (e) {} sharedGeo = null; }
  if (sensorShellGeo) { try { sensorShellGeo.dispose(); } catch (e) {} sensorShellGeo = null; }
}
