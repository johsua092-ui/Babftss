/* ================================================================
   physicsRapier.js — MESIN FISIKA RAPIER (rapier3d-compat)
   ================================================================
   MENGGANTIKAN physicsEngine.js (mesin AABB sederhana) — API SAMA PERSIS,
   sehingga integrasi app nyaris tidak berubah (hanya ganti import).

   KENAPA DIGANTI (keluhan user, terbukti lewat probe):
   Mesin AABB lama TIDAK BISA menghasilkan pantulan kacau:
     - rotasi tidak berpengaruh (AABB simetris)
     - tidak ada angular velocity -> block tak pernah berputar
     - pantulan selalu lurus vertikal (tanpa komponen horizontal)
   Terukur: block bouncy dirotasi kacau -> geser 0.0000, putar 0.0000.
   Dengan rapier: geser 7.77, putar 3.03 (terbukti, test_physics_rapier.mjs).

   DESAIN (tetap hemat, sesuai syarat user "jangan berat"):
   - Block ANCHORED (default semua) = body FIXED di rapier (statis, 0 biaya
     simulasi) -> bisa ditabrak block yang jatuh.
   - Block UNANCHORED = body DYNAMIC -> disimulasikan penuh (torsi, inersia,
     gesekan, putaran).
   - rapier SLEEP bawaan (setCanSleep) -> block diam berhenti dihitung.
   - Hanya block yang bergerak yang di-sync balik ke mesh tiap frame.

   Modul ini adalah SATU-SATUNYA pemilik dunia rapier. App memanggil API-nya.

   ── LAZY-LOAD (optimasi ukuran, 2026-09-20) ──
   WASM rapier besar (±3.9 MB chunk). Supaya halaman awal tidak berat, modul
   rapier TIDAK di-import statis di sini. Sebaliknya:
     - konstanta (GRAVITY/FIXED_DT/MAX_FRAME_DT) hidup di physicsEngine.js (ringan)
     - `loadRapier()` = dynamic import, dipanggil saat dibutuhkan (init scene fisika)
   Semua fungsi lain menunggu `RAPIER` siap (guard `if (!RAPIER) return ...`).
   ================================================================ */
import { PHYS_BY_SLUG, MAX_SUBSTEPS, GRAVITY, FIXED_DT, MAX_FRAME_DT } from './physicsEngine.js';
import { SW_BBOX } from './nsiSwitch.js';

export { GRAVITY, FIXED_DT, MAX_FRAME_DT };

/** Modul rapier (diisi oleh loadRapier — dynamic import, lazy). */
let RAPIER = null;
let world = null;
let ready = false;
let groundBody = null;
const bodyByMesh = new Map();   // mesh -> RAPIER.RigidBody
const metaByMesh = new Map();   // mesh -> { halfExtents, lastScale }
// mesh yang body-nya SEDANG dipaksa Fixed oleh assembly (anchored menyebar).
// Dipakai supaya saat kelompok kehilangan anggota anchored, body DIKEMBALIKAN
// ke Dynamic (bug "tidak bisa jatuh" 2026-12-15).
const assemblyLocked = new Set();
// Offset weld relatif terhadap root kelompok: { root, off (Vector3 lokal), q (Quaternion lokal) }.
// Selama kelompok bebas, non-root MENGIKUTI root dengan offset ini -> drift relatif 0.
const assemblyOffset = new Map();
// Blok yang collider-nya DINONAKTIFKAN karena jadi anggota assembly (non-root).
// WAJIB diaktifkan kembali begitu keluar dari assembly.
const colliderDisabled = new Set();
// Grup collision per assembly (bit 1..15): anggota satu assembly tidak saling
// bertabrakan, tapi tetap bertabrakan dengan dunia dan blok lain.
let assemblySeq = 0;
const collisionGroupOf = new Map();   // root mesh -> nomor grup
let assemblyDipakai = new Set();       // anggota assembly pada frame ini (untuk hysteresis)

/** Apakah mesin sudah siap (rapier init selesai). */
export function isReady() { return ready; }

/**
 * Muat modul rapier (dynamic import — kode rapier+WASM di chunk TERPISAH).
 * Idempoten: aman dipanggil berkali-kali.
 */
export async function loadRapier() {
  if (RAPIER) return RAPIER;
  const mod = await import('@dimforge/rapier3d-compat');
  RAPIER = mod.default || mod;
  return RAPIER;
}

/**
 * Inisialisasi rapier (async — dipanggil sekali dari init scene app).
 * Aman dipanggil berkali-kali (idempoten).
 */
export async function initRapierPhysics() {
  if (ready) return true;
  try {
    await loadRapier();
    await RAPIER.init();
    world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    world.timestep = FIXED_DT;
    // SISTEM LAMA DIBUANG (perintah pemilik 2026-12-15: "sistem lama hapus aja").
    // contactSkin + predictionDistance + flat-lock dulu ada di sini; semuanya
    // menyebabkan blok terdorong beberapa studs / tertahan saat miring.
    // Kini menempel ditangani ASSEMBLY (lihat stepWorld), bukan contact hack.
    // Lantai: permukaan atas tepat di y = 0 (block duduk di y=0.5).
    // Restitution = GROUND_RESTITUTION (1.0) + aturan gabung Multiply → lantai
    // NETRAL (faktor 1.0): sifat pantul ditentukan SEPENUHNYA oleh block.
    groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(500, 0.5, 500)
        .setFriction(0.5)
        .setRestitution(GROUND_RESTITUTION)
        .setRestitutionCombineRule(restCombine())
        .setFrictionCombineRule(fricCombine()),
      groundBody,
    );
    ready = true;
    return true;
  } catch (e) {
    console.warn('[physicsRapier] init gagal:', e && e.message);
    return false;
  }
}

/**
 * KULIT SENTUH LAMA DIHAPUS (perintah pemilik 2026-12-15: "sistem lama hapus aja").
 * Dulu contactSkin 0.05 + prediction 0.04 dipakai supaya celah mikro "menempel".
 * TERUKUR: contactSkin justru MENDORONG blok menjauh tiap frame (celah samping
 * 0 -> 0.023 dalam 3 frame) sehingga posisi berubah walau kecil.
 * Sekarang: menempel = ASSEMBLY (deteksi jarak di stepWorld), tanpa contact hack.
 *
 * ⚠️ ATURAN MUTLAK PEMILIK (2026-12-15): "hitbox harus benar-benar ngepress
 * ukuran block-nya". Toleransi 0.15 blok dulu membuat blok MELAYANG di pinggir
 * blok lain padahal tidak bersentuhan. Nilai ini kini hanya menutup derau
 * angka float (mikro-studs), bukan celah yang bisa dilihat.
 */
export const LENGKET_JARAK = 0.002;  // blok (0.2%) - hanya toleransi float

/**
 * SATU tempat membuat collider blok: celah mikro tetap dihitung menempel.
 * ⚠️ Jangan membuat ColliderDesc di tempat lain (dulu jalur "ukuran berubah"
 * lupa setContactSkin -> toleransi hilang saat block di-scale).
 */
function buatColliderBlok(RAPIER, body, he, ph, mesh) {
  return RAPIER.ColliderDesc.cuboid(he.x, he.y, he.z)
    .setRestitution(ph.restitution)
    .setFriction(ph.friction)
    .setRestitutionCombineRule(restCombine())
    .setFrictionCombineRule(fricCombine())
    .setCollisionGroups((mesh && mesh.userData && mesh.userData.noCollision) ? 0x00010000 : 0x0001FFFF);
}

/** Sifat fisik per slug (restitution/friction) — dipakai untuk collider. */
function physOf(slug) {
  const p = PHYS_BY_SLUG[slug] || PHYS_BY_SLUG._default;
  return { restitution: p.restitution, friction: p.friction };
}

/**
 * Aturan gabung restitution — WAJIB `Multiply`.
 *
 * JEBAKAN #1 (keluhan user "daya pantul bouncy malah BERKURANG"): RAPIER default
 * memakai `Average`. Saat bouncy (0.92) menabrak lantai (0.20):
 *   (0.20 + 0.92) / 2 = 0.56  → daya pantul bouncy DILARUTKAN jadi 0.56.
 * JEBAKAN #2: memperbaikinya dengan `Max` memang membuat bouncy kuat TAPI membuat
 * SEMUA block ikut mantul (ice & grass) karena `max(lantai, block)`.
 *
 * SOLUSI FINAL: `Multiply` + lantai restitution 1.0
 *   bouncy : 0.92 × 1.0 = 0.92  → mantul KUAT
 *   ice    : 0.04 × 1.0 = 0.04  → TIDAK mantul
 *   grass  : 0.04 × 1.0 = 0.04  → TIDAK mantul
 *
 * CATATAN LAZY-LOAD: nilai ini diambil lewat FUNGSI (bukan konstanta modul),
 * karena modul rapier dimuat belakangan (dynamic import) — konstanta tingkat
 * modul akan dievaluasi saat RAPIER masih null → TypeError.
 */
function restCombine() { return RAPIER.CoefficientCombineRule.Multiply; }
function fricCombine() { return RAPIER.CoefficientCombineRule.Max; }
/** Lantai netral untuk restitution (faktor 1.0 pada aturan Multiply). */
const GROUND_RESTITUTION = 1.0;

// FLAT-LOCK DIHAPUS (perintah pemilik 2026-12-15: "sistem lama hapus aja").
// Dulu: bila blok masih mendekati tegak, angvel dinolkan. Efek yang dirasakan
// pemilik: block yang jatuh miring ke atas block lain seperti "ada yang menahan
// di depan padahal tidak ada apa-apa". Menahan putaran secara diam-diam itu
// bukan fisika. Kini rotasi bebas.

/** Half-extent collider dari mesh (memperhitungkan scale non-uniform). */
function halfExtentsOf(mesh) {
  // ATURAN MUTLAK PEMILIK (2026-12-15): hitbox = yang TERLIHAT.
  // Modul yang tahu bentuk terlihatnya (mis. Lever: bodi + tuas) menulis
  // ukuran lokal di userData.__hitboxSize saat dipasang. Scale tetap dihitung.
  const hb = mesh.userData && mesh.userData.__hitboxSize;
  if (hb && hb.length === 3) {
    return {
      x: Math.max(0.01, (hb[0] / 2) * Math.abs(mesh.scale.x || 1)),
      y: Math.max(0.01, (hb[1] / 2) * Math.abs(mesh.scale.y || 1)),
      z: Math.max(0.01, (hb[2] / 2) * Math.abs(mesh.scale.z || 1)),
    };
  }
  // bab 254 r20 (laporan pemilik 28 Nov: switch unanchor TENGGELAM saat jatuh):
  // geometri utama switch = HOUSING saja (bilah & panel indikator = anak mesh),
  // bbox-nya y −0.1638..−0.0038 → tengah bbox −0.0838 DI BAWAH origin, sedangkan
  // collider cuboid selalu dipusatkan di origin body → visual tenggelam 0.0838
  // block saat rest. Pakai bbox model PENUH (SW_BBOX — pusat origin persis
  // bab 249) supaya collider = yang terlihat.
  if (mesh.userData && mesh.userData.isSwitch) {
    const sx = Math.abs(mesh.scale.x || 1), sy = Math.abs(mesh.scale.y || 1), sz = Math.abs(mesh.scale.z || 1);
    return {
      x: Math.max(0.01, (SW_BBOX[0] / 2) * sx),
      y: Math.max(0.01, (SW_BBOX[1] / 2) * sy),
      z: Math.max(0.01, (SW_BBOX[2] / 2) * sz),
    };
  }
  const g = mesh.geometry;
  if (!g) return { x: 0.5, y: 0.5, z: 0.5 };
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox;
  return {
    x: Math.max(0.01, Math.abs((bb.max.x - bb.min.x) / 2) * Math.abs(mesh.scale.x || 1)),
    y: Math.max(0.01, Math.abs((bb.max.y - bb.min.y) / 2) * Math.abs(mesh.scale.y || 1)),
    z: Math.max(0.01, Math.abs((bb.max.z - bb.min.z) / 2) * Math.abs(mesh.scale.z || 1)),
  };
}

/**
 * Ambil / buat body rapier untuk sebuah mesh.
 * anchored !== false -> FIXED (statis); anchored === false -> DYNAMIC.
 */
export function ensureBody(mesh, slug) {
  if (!ready || !RAPIER || !mesh) return null;
  const resolvedSlug = slug || (mesh.userData && mesh.userData.blockSlug) || null;
  let body = bodyByMesh.get(mesh);
  const he = halfExtentsOf(mesh);

  if (!body) {
    const anchored = !(mesh.userData && mesh.userData.anchored === false);
    const desc = (anchored ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic())
      .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
      .setRotation({ x: mesh.quaternion.x, y: mesh.quaternion.y, z: mesh.quaternion.z, w: mesh.quaternion.w });
    if (!anchored) desc.setCanSleep(true).setLinearDamping(0).setAngularDamping(0.02);
    body = world.createRigidBody(desc);
    const ph = physOf(resolvedSlug);
    // Collision OFF (jika user sudah mematikannya sebelum body dibuat):
    // membership 0x0001, filter 0x0000 → tembus tapi tetap disimulasikan.
    world.createCollider(buatColliderBlok(RAPIER, body, he, ph, mesh), body);
    bodyByMesh.set(mesh, body);
    metaByMesh.set(mesh, { he, slug: resolvedSlug });
    if (mesh.userData) mesh.userData.__rapierBody = body;
  }
  return body;
}

/**
 * Sinkronkan transform MESH -> BODY rapier.
 *
 * WAJIB untuk block yang SEDANG ANCHORED (statis): user memindahkan/memutar block
 * lewat gizmo TransformControls yang hanya mengubah MESH Three.js. Body rapier
 * TIDAK ikut berubah. Akibatnya saat Anchor dilepas, rapier "menarik" block balik
 * ke posisi LAMA -> block TER-TELEPORT ke tanah (bug kritis yang dilaporkan user).
 *
 * Terukur (sebelum fix): mesh diangkat ke y=5, anchor dilepas -> 1 step kemudian
 * y=0.500 (teleport); rotasi [0.601,0.018,0.769,0.218] -> [0.001,0,0,1] (hilang).
 *
 * Mesh = SUMBER KEBENARAN selama block anchored. Begitu anchor dilepas
 * (dynamic), body menjadi sumber kebenaran (lihat stepWorld).
 */
export function syncBodyFromMesh(mesh) {
  if (!ready || !RAPIER || !mesh) return;
  const body = bodyByMesh.get(mesh);
  if (!body) return;
  body.setTranslation({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }, true);
  body.setRotation({ x: mesh.quaternion.x, y: mesh.quaternion.y, z: mesh.quaternion.z, w: mesh.quaternion.w }, true);
}

/**
 * Bangunkan (saat Anchor dilepas): sinkron posisi/rotasi TERBARU dari mesh dulu,
 * baru jadikan DYNAMIC — supaya block jatuh dari posisi yang user lihat (bukan
 * posisi lama). Ini yang mencegah "teleport ke tanah".
 */
export function wakeBody(mesh) {
  if (!ready || !RAPIER || !mesh) return null;
  const body = ensureBody(mesh);
  if (!body) return null;
  syncBodyFromMesh(mesh);                              // ← KUNCI fix teleport
  body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  // ── DAMPING WAJIB DI-SET DI SINI (bug kritis yang dilaporkan user) ──
  // Block dibuat sebagai FIXED (anchored) sehingga setLinearDamping/
  // setAngularDamping di ensureBody TIDAK pernah terpasang. Saat body diubah
  // jadi Dynamic, damping = 0 → noise numerik tumbukan MENUMPUK tanpa redaman →
  // block berputar sendiri & menyimpang LIAR walau dijatuhkan TEGAK.
  // Terukur (sebelum fix): bouncy tegak -> drift 8.23 (harusnya < 0.05).
  // Nilai: linear 0 (energi pantul utuh), angular 0.35 (redam noise, tapi
  // putaran asli dari tumbukan sudut TETAP hidup → pantulan tetap kacau).
  body.setLinearDamping(0);
  body.setAngularDamping(0.35);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  body.wakeUp();
  return body;
}

/** Tidurkan (saat Anchor dicentang): sinkron posisi terbaru lalu kunci (FIXED). */
export function sleepBody(mesh) {
  if (!ready || !RAPIER || !mesh) return null;
  const body = ensureBody(mesh);
  if (!body) return null;
  syncBodyFromMesh(mesh);                              // ikuti posisi terkini
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  return body;
}

/** Apakah mesh ini punya body rapier aktif (dipakai deteksi jatuh ke void). */
export function hasBody(mesh) {
  return !!(ready && mesh && bodyByMesh.has(mesh));
}

/** Hapus body (dipakai saat block dihapus / cleanup). */
export function removeBody(mesh) {
  if (!ready || !RAPIER || !mesh) return;
  const body = bodyByMesh.get(mesh);
  if (body) {
    world.removeRigidBody(body);
    bodyByMesh.delete(mesh);
    metaByMesh.delete(mesh);
    assemblyLocked.delete(mesh);
    assemblyOffset.delete(mesh);
    colliderDisabled.delete(mesh);
    collisionGroupOf.delete(mesh);
    if (mesh.userData) delete mesh.userData.__rapierBody;
  }
}

/** Bangunkan body dynamic yang kehilangan support saat block fixed dihapus.
 * Pemeriksaan AABB longgar pada bidang XZ mencari block di atas support; gravity
 * Rapier akan menentukan gerak setelah body dibangunkan. */
export function wakeBodiesAfterSupportRemoval(removed, remaining = []) {
  if (!ready || !RAPIER || !removed || !Array.isArray(remaining)) return 0;
  const a = halfExtentsOf(removed);
  const ax0 = removed.position.x - a.x, ax1 = removed.position.x + a.x;
  const az0 = removed.position.z - a.z, az1 = removed.position.z + a.z;
  const top = removed.position.y + a.y;
  let awakened = 0;
  for (const mesh of remaining) {
    if (!mesh || !mesh.userData || mesh.userData.anchored !== false) continue;
    if (mesh.position.y < top - 0.02) continue;
    const b = halfExtentsOf(mesh);
    const bx0 = mesh.position.x - b.x, bx1 = mesh.position.x + b.x;
    const bz0 = mesh.position.z - b.z, bz1 = mesh.position.z + b.z;
    const overlapX = Math.min(ax1, bx1) - Math.max(ax0, bx0);
    const overlapZ = Math.min(az1, bz1) - Math.max(az0, bz0);
    if (overlapX <= 0.01 || overlapZ <= 0.01) continue;
    const body = bodyByMesh.get(mesh);
    if (!body) continue;
    body.wakeUp();
    body.setLinvel({ x: 0, y: -0.02, z: 0 }, true);
    awakened++;
  }
  return awakened;
}

/**
 * COLLISION ON/OFF (fitur Property → tombol "Collision").
 *
 * JEBAKAN API (terukur, JANGAN ulangi): `collider.setEnabled(false)` BUKAN cara
 * yang benar — block jadi TIDAK JATUH SAMA SEKALI (y tetap 5.000 setelah 1 detik;
 * massa/partisipasi simulasi hilang), padahal kita ingin block tetap jatuh TAPI
 * menembus segalanya.
 *
 * CARA BENAR (terukur): `setCollisionGroups(0x00010000)` — membership = 0x0001,
 * filter = 0x0000 → TIDAK berinteraksi dengan apa pun (tembus lantai & block
 * lain) tapi tetap disimulasikan penuh (gravitasi tetap bekerja).
 * Terukur: block jatuh tembus ke y=-44.1 (menembus lantai) ✅
 *
 * @param {object} mesh
 * @param {boolean} on  true = collision aktif (normal), false = tembus
 */
export function setBodyCollision(mesh, on) {
  if (!ready || !RAPIER || !mesh) return;
  const body = bodyByMesh.get(mesh);
  if (!body) return;
  for (let i = 0; i < body.numColliders(); i++) {
    const c = body.collider(i);
    if (!c) continue;
    // membership 0x0001, filter 0x0000 (tembus) | filter 0xFFFF (normal)
    c.setCollisionGroups(on ? 0x0001FFFF : 0x00010000);
  }
  if (mesh.userData) mesh.userData.noCollision = !on;
}

/**
 * Langkah dunia fisika + sinkronkan transform balik ke mesh.
 * Signature SAMA dengan physicsEngine.stepWorld (drop-in replacement).
 *
 * @returns {number} jumlah block yang masih bergerak (0 = semua tenang)
 */
export function stepWorld(THREE, entries, dt, groundY = 0, statics = []) {
  if (!ready || !RAPIER || !world) return 0;

  // Pastikan block statis (anchored) punya body FIXED sebagai penghalang.
  for (const s of statics) {
    if (s && s.mesh && !bodyByMesh.has(s.mesh)) ensureBody(s.mesh);
  }
  // Pastikan semua block yang bergerak punya body DYNAMIC.
  for (const e of entries) {
    if (!e || !e.mesh) continue;
    if (!bodyByMesh.has(e.mesh)) { ensureBody(e.mesh); wakeBody(e.mesh); }
  }

  // Sinkronkan ukuran collider kalau block di-scale (non-uniform).
  for (const e of entries) {
    const mesh = e.mesh;
    const meta = metaByMesh.get(mesh);
    const body = bodyByMesh.get(mesh);
    if (!meta || !body) continue;
    const he = halfExtentsOf(mesh);
    if (Math.abs(he.x - meta.he.x) > 1e-4 || Math.abs(he.y - meta.he.y) > 1e-4 || Math.abs(he.z - meta.he.z) > 1e-4) {
      // ganti collider (hapus semua lalu buat baru)
      for (let i = body.numColliders() - 1; i >= 0; i--) {
        const c = body.collider(i);
        if (c) world.removeCollider(c, true);
      }
      const ph = physOf(meta.slug);
      world.createCollider(buatColliderBlok(RAPIER, body, he, ph, mesh), body);
      meta.he = he;
    }
  }

  // ── ASSEMBLY SEPERTI ROBLOX (perintah pemilik 2026-12-15: "tiru itu persis") ──
  // Dokumentasi Roblox (create.roblox.com/docs/physics/assemblies):
  //   • part yang bersentuhan/ter-weld = SATU assembly (satu rigid body)
  //   • anchored MENYEBAR: "Part lain dalam Assembly itu ikut ter-anchor secara implisit"
  //   • massa assembly anchored = tak terhingga -> solver tidak bisa menggesernya
  //   • dua part anchored tidak saling mendorong (weld antar keduanya nonaktif)
  // Kita tiru: kelompok sentuh dibentuk tiap frame; bila ADA anggota anchored,
  // SELURUH kelompok diperlakukan anchored (statis, posisi PERSIS, tanpa dorong).
  // Bila tidak ada yang anchored, kelompok jatuh sebagai satu kesatuan.
  //
  // ⚠️ DITERAPKAN SEBELUM world.step() (laporan pemilik: "dia gerak pindah
  // posisi ketika saya unanchor"). App memanggil wakeBody saat klik unanchor
  // (body jadi Dynamic). Bila kunci baru dipasang SESUDAH step, ada SATU frame
  // di mana blok tertopang sudah bergerak. Dengan kunci SEBELUM step, tidak
  // ada satu pun frame gerak selama masih ada yang menopang.
  terapkanAssembly(THREE, entries, statics);

  // Majukan dunia dengan langkah TETAP (gaya Roblox: 240 Hz).
  let step = Math.min(dt, MAX_FRAME_DT);
  let iter = 0;
  while (step > 1e-6 && iter < MAX_SUBSTEPS) {
    world.step();
    step -= FIXED_DT;
    iter++;
  }

  // Setelah step: bersihkan offset weld yang tidak terpakai (hysteresis).
  bersihkanAssembly();

  // Sinkronkan transform dari body -> mesh (hanya yang bergerak).
  let moving = 0;
  for (const e of entries) {
    const mesh = e.mesh;
    const body = bodyByMesh.get(mesh);
    if (!body) continue;
    const t = body.translation();
    const r = body.rotation();
    mesh.position.set(t.x, t.y, t.z);
    mesh.quaternion.set(r.x, r.y, r.z, r.w);
    if (!body.isSleeping()) moving++;
  }
  return moving;
}

// ════════════════════════════════════════════════════════════════════════════
// ASSEMBLY (sistem baru) — dipisah dari stepWorld supaya kunci diterapkan
// SEBELUM world.step() (tidak ada satu frame pun blok tertopang ikut bergerak).
// ════════════════════════════════════════════════════════════════════════════
function terapkanAssembly(THREE, entries, statics) {
    // Nomor grup collision DITETAPKAN ULANG tiap frame (bukan permanen).
    // JEBAKAN terukur: nomor permanen habis lalu BERULANG setelah 15 assembly ->
    // dua assembly berbeda berbagi bit -> filter salah -> drift MEMBESAR antar
    // percobaan (0.18 -> 0.88 -> 2.39). setCollisionGroups dipanggil tiap frame,
    // jadi menetapkan ulang tiap frame selalu konsisten.
    collisionGroupOf.clear();
    assemblySeq = 0;
    const kotak = (m) => {
      const he = halfExtentsOf(m);
      const bd = bodyByMesh.get(m);
      const t2 = bd ? bd.translation() : m.position;
      return { min: { x: t2.x - he.x, y: t2.y - he.y, z: t2.z - he.z },
               max: { x: t2.x + he.x, y: t2.y + he.y, z: t2.z + he.z } };
    };
    const daftar = [];
    for (const e of entries) if (e && e.mesh) daftar.push(e.mesh);
    for (const st of statics) if (st && st.mesh) daftar.push(st.mesh);
    const cache = new Map(daftar.map((m) => [m, kotak(m)]));
    const menempel = (a, b2) => {
      const gx = Math.max(b2.min.x - a.max.x, a.min.x - b2.max.x);
      const gy = Math.max(b2.min.y - a.max.y, a.min.y - b2.max.y);
      const gz = Math.max(b2.min.z - a.max.z, a.min.z - b2.max.z);
      const celah = [gx, gy, gz].filter((g) => g > 0);
      const tumpuk = [gx, gy, gz].filter((g) => g <= 0);
      if (celah.length > 1) return false;
      if (celah.length === 1 && celah[0] > LENGKET_JARAK) return false;
      return tumpuk.length + celah.length === 3;
    };
    // union-find kelompok sentuh
    const induk = new Map(daftar.map((m) => [m, m]));
    const cari = (m) => {
      let r = m;
      while (induk.get(r) !== r) r = induk.get(r);
      while (induk.get(m) !== r) { const n2 = induk.get(m); induk.set(m, r); m = n2; }
      return r;
    };
    const gabung = (x, yy) => { induk.set(cari(x), cari(yy)); };
    for (let i2 = 0; i2 < daftar.length; i2++) {
      for (let j2 = i2 + 1; j2 < daftar.length; j2++) {
        if (menempel(cache.get(daftar[i2]), cache.get(daftar[j2]))) gabung(daftar[i2], daftar[j2]);
      }
    }
    const kelompok = new Map();
    for (const m of daftar) {
      const k = cari(m);
      if (!kelompok.has(k)) kelompok.set(k, []);
      kelompok.get(k).push(m);
    }
    // ── OFFSET WELD (kunci rigid) ──
    // Dokumen Roblox: assembly = part yang di-WELD (bukan yang sekadar bersentuhan).
    // Terukur sebelum kunci: dua blok menempel yang jatuh bebas bergeser relatif
    // sampai 0.2117 studs (kontak solver bukan ikatan kaku). Solusi paling dekat
    // dengan Roblox (satu rigid body): non-root MENGIKUTI pose root dengan offset
    // TETAP -> geser relatif 0 secara konstruksi.
    const dipakai = new Set();
    for (const anggota of kelompok.values()) {
      const adaAnchored = anggota.some((m) => m.userData && m.userData.anchored !== false);
      if (adaAnchored) {
        // Offset weld dibekukan dari susunan ANCHORED yang persis (posisi di sini
        // dikunci ke mesh). Terukur: bila offset baru dibuat saat kelompok pertama
        // jatuh, drift frame 0-2 sudah terbakar (0.31 studs) sebelum kunci aktif.
        if (anggota.length >= 2) {
          // ROOT WAJIB STABIL SELAMANYA untuk kelompok ini (id terkecil). JEBAKAN
          // terukur: root "volume terbesar" bisa BERGANTI antar frame (tie), offset
          // direkam ulang dari posisi yang sudah melenceng -> drift membesar.
          let rootA = anggota[0];
          for (const m of anggota) if ((m.id || 0) < (rootA.id || 0)) rootA = m;
          const rpA = rootA.position, rqAi = rootA.quaternion.clone().invert();
          for (const m of anggota) {
            if (m === rootA) { assemblyOffset.delete(m); continue; }
            const recLama = assemblyOffset.get(m);
            if (!recLama || recLama.root !== rootA) {
              assemblyOffset.set(m, { root: rootA, off: m.position.clone().sub(rpA).applyQuaternion(rqAi), q: rqAi.clone().multiply(m.quaternion) });
            }
          }
        }
        for (const m of anggota) {
          const body = bodyByMesh.get(m);
          if (!body) continue;
          // SISTEM ANTI UNANCHOR (permintaan pemilik 2026-12-15): "bila sedikit
          // saja block anchored nyentuh block unanchored -> block TETAP DIAM".
          // Jadi selama kelompok ini masih punya anggota anchored, SEMUA anggota
          // (termasuk yang unanchored) dikunci diam di tempat.
          // posisi PERSIS seperti mesh (bukan hasil solver) + tidak ada dorongan
          body.setTranslation({ x: m.position.x, y: m.position.y, z: m.position.z }, true);
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          body.setGravityScale(0, true);
          if (!body.isFixed()) { try { body.setBodyType(RAPIER.RigidBodyType.Fixed, true); } catch (e) {} }
          assemblyLocked.add(m);
        }
        continue;
      }
      // Kelompok bebas: lepaskan kunci anchored lama (bug "tidak bisa jatuh").
      // ── SISTEM ANTI UNANCHOR (permintaan pemilik 2026-12-15) ──
      // "Selama masih ada yang nempel -> diam. Gap sekecil berapapun -> mode
      //  unanchored, fisika masuk." Bila kelompok tak punya anggota anchored,
      // body unanchored yang MASIH terkunci (Fixed) WAJIB Dynamic.
      // JEBAKAN terukur: mereset kecepatan TIAP FRAME membuat blok bebas tak
      // bisa mempercepat jatuh (melayang di y≈2). Reset HANYA saat transisi.
      for (const m of anggota) {
        const body = bodyByMesh.get(m);
        if (!body) continue;
        const sendiriAnchored = !(m.userData && m.userData.anchored === false);
        if (sendiriAnchored) continue;             // blok anchored asli: biarkan
        const transisi = body.isFixed() || assemblyLocked.has(m);
        if (!transisi) continue;
        assemblyLocked.delete(m);
        body.setGravityScale(1, true);
        try { body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); } catch (e) {}
        body.setLinearDamping(0);
        body.setAngularDamping(0.35);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        body.wakeUp();
      }
      if (anggota.length < 2) { if (anggota[0]) assemblyOffset.delete(anggota[0]); continue; }
      // root stabil = volume terbesar (tie -> urutan pertama)
      let root = anggota[0];
      for (const m of anggota) if ((m.id || 0) < (root.id || 0)) root = m;
      const rb = bodyByMesh.get(root);
      if (!rb) continue;
      // kelompok "baru": belum ada offset untuk anggota ini terhadap root ini
      // ── COLLISION FILTERING ANTAR ANGGOTA ASSEMBLY ──
      // Part dalam satu assembly Roblox tidak bertabrakan satu sama lain.
      // Terukur (sebelum ini): dua blok menempel yang jatuh bebas saling
      // mendorong (dx 0.22) walau pose sudah dikunci -> kelompok pecah.
      // Semantik Rapier: groups = (membership << 16) | filter. Dua collider
      // bertabrakan bila (m1 & f2) != 0 DAN (m2 & f1) != 0.
      // JEBAKAN (terukur dari kode sendiri): filter yang MEMUAT bit grup sendiri
      // membuat anggota tetap saling bertabrakan. Aturan benar:
      //   membership = bit grup sendiri | bit dunia (0x0001)
      //   filter     = SEMUA bit KECUALI bit grup sendiri
      let grup = collisionGroupOf.get(root);
      if (grup === undefined) {
        grup = assemblySeq;
        assemblySeq = (assemblySeq + 1) % 15;
        collisionGroupOf.set(root, grup);
      }
      const bitGrup = 1 << (grup + 1);           // bit 1..15 (bit 0 = dunia)
      const groupsAnggota = (((bitGrup | 0x0001) & 0xFFFF) << 16) | ((~bitGrup) & 0xFFFF);
      for (const m of anggota) {
        const bd = bodyByMesh.get(m);
        if (!bd) continue;
        for (let ci = 0; ci < bd.numColliders(); ci++) {
          const col = bd.collider(ci);
          if (col) col.setCollisionGroups(groupsAnggota);
        }
      }
      // JEBAKAN (terukur: drift 0.448 walau offset sudah benar): memakai
      // root.position = posisi MESH = frame SEBELUMNYA, bukan pose body root
      // saat ini -> non-root selalu tertinggal satu frame -> menumpuk jadi drift.
      // Selalu baca pose TERKINI dari body root (rb), bukan dari mesh.
      const rt = rb.translation(), rr = rb.rotation();
      const rp = new THREE.Vector3(rt.x, rt.y, rt.z);
      const rq = new THREE.Quaternion(rr.x, rr.y, rr.z, rr.w);
      const rqi = rq.clone().invert();
      const rv = rb.linvel(), ra = rb.angvel();
      for (const m of anggota) {
        dipakai.add(m);
        if (m === root) continue;
        const body = bodyByMesh.get(m);
        if (!body) continue;
        let rec = assemblyOffset.get(m);
        if (rec && rec.root === root) {
          // Offset lama dari hysteresis hanya sah bila blok memang masih di tempat
          // relatif yang sama (bukan dipindah user). Bila menyimpang jauh -> buang.
          const cek = rec.off.clone().applyQuaternion(rq).add(rp);
          const bt2 = body.translation();
          if (Math.hypot(cek.x - bt2.x, cek.y - bt2.y, cek.z - bt2.z) > 1.0) rec = null;
        }
        if (!rec || rec.root !== root) {
          // JEBAKAN (terukur: drift 0.083 sisa): offset dari m.position (MESH =
          // frame sebelumnya) dikurangi pose body root (frame ini) mencampur dua
          // waktu -> offset salah sejak lahir. Offset WAJIB dari pose BODY
          // keduanya pada INSTANT yang sama.
          const bt = body.translation(), brr = body.rotation();
          const bp = new THREE.Vector3(bt.x, bt.y, bt.z);
          const bq = new THREE.Quaternion(brr.x, brr.y, brr.z, brr.w);
          rec = { root, off: bp.sub(rp).applyQuaternion(rqi), q: rqi.clone().multiply(bq) };
          assemblyOffset.set(m, rec);
        }
        const target = rec.off.clone().applyQuaternion(rq).add(rp);
        const tq = rq.clone().multiply(rec.q);
        body.setTranslation({ x: target.x, y: target.y, z: target.z }, true);
        body.setRotation({ x: tq.x, y: tq.y, z: tq.z, w: tq.w }, true);
        body.setLinvel(rv, true);
        body.setAngvel(ra, true);
      }
    }
    assemblyDipakai = dipakai;
}

/** Hysteresis offset weld + hidupkan collider yang tak lagi dipakai assembly.
 *  Dipanggil SETELAH world.step() (bukan bagian dari kunci). */
function bersihkanAssembly() {
    const dipakai = assemblyDipakai;
    // HYSTERESIS (terukur: drift 0.16 sisa): kelompok pecah SESAAAT saat mendarat
    // (tabrakan menyelip di antara dua blok) -> offset dihapus -> dibuat ulang dari
    // posisi yang sudah menyimpang -> penyimpangan TERBEKUK permanen.
    // Offset dipertahankan selama beberapa frame setelah tidak terpakai.
    for (const [m, rec] of [...assemblyOffset.entries()]) {
      if (dipakai.has(m)) { rec.idle = 0; continue; }
      rec.idle = (rec.idle || 0) + 1;
      if (rec.idle > 180) assemblyOffset.delete(m);
    }
    // Collider yang tadi dinonaktifkan karena assembly WAJIB hidup lagi begitu
    // blok keluar dari assembly (mis. user memisahkan blok).
    for (const m of [...colliderDisabled]) {
      if (dipakai.has(m)) continue;
      colliderDisabled.delete(m);
      const bd = bodyByMesh.get(m);
      if (!bd) continue;
      for (let ci = 0; ci < bd.numColliders(); ci++) {
        const col = bd.collider(ci);
        if (col) { try { col.setEnabled(true); } catch (e) {} }
      }
    }
}

/** Hapus SEMUA body (dipakai tes untuk isolasi antar-skenario). */
export function clearAllBodies() {
  if (!ready || !RAPIER || !world) return;
  for (const [, body] of bodyByMesh) { try { world.removeRigidBody(body); } catch (e) { /* noop */ } }
  bodyByMesh.clear();
  metaByMesh.clear();
}

/** Bersihkan semua body (cleanup unmount). */
export function disposePhysics() {
  if (!ready || !RAPIER || !world) return;
  for (const [, body] of bodyByMesh) { try { world.removeRigidBody(body); } catch (e) { /* noop */ } }
  bodyByMesh.clear();
  metaByMesh.clear();
}
