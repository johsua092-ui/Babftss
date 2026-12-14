// nsiGlue.js — NSI L3 #22 "Glue".
// NSI mechanical OUTPUT yang habis sekali pakai (perintah pemilik 2026-12-13):
//  • menerima sinyal ON (berapa pun lamanya) -> LANGSUNG MENGHILANG (seperti dihapus)
//  • user mengklik blok ini (mode kamera/avatar, harus dekat) -> MENGHILANG juga
//
// Bentuk (3 foto referensi + kritik desain Claude r1):
//   kubus ber-chamfer (chamfered cube) low-poly flat-shaded: 6 panel muka inset,
//   12 strip bevel di rusuk, 8 facet sudut. Warna keluarga krem-kuning.
//   Port sambung: tengah panel atas (penanda hanya saat tool Binding aktif).

export const NSI_GLUE_SLUG = 'glue';
export const NSI_GLUE_NAME = 'Glue';
export const NSI_GLUE_LABEL = 'Glue';

// 2x2x2 studs = 1x1x1 blok (1 blok = 2 studs).
export const NSI_GLUE_SIZE = [1, 1, 1];

// ── palet (foto: panel kuning mentega, bevel krem pucat) ──────────────────
const GLUE_PANEL = '#FFF6C6';
const GLUE_BEVEL = '#F7F0D2';
const GLUE_BEVEL_GELAP = '#E6DDA8';
const GLUE_FACET = '#FFFFEE';

// ── proporsi ─────────────────────────────────────────────────────────────
// Struktur polihedron cembung 26 sisi (Claude r2): 6 panel + 12 strip + 8
// segitiga sudut, dibangun dari 24 vertex (+-1, +-s, +-s) dengan s = 0.75.
// Dulu saya merakit 26 quad satuan-satuan dan hasilnya rusak (strip hilang,
// keluar siluet, segitiga tidak konsisten, sliver) - skor 4/10. JANGAN ULANGI.
// ⚠️ Satu angka untuk bentuk polihedron (vertex (+-1,+-s,+-s)). Mencoba memisahkan
// potongan luar dan panel dalam MERUSAK hull (bbox 0.828, 20 segitiga) - jangan
// diulang. Lebar pita diatur lewat angka ini saja.
export const GLUE_S = 0.88;   // pita ~12% (referensi 3), siluet hampir persegi
// Kedalaman panel tenggelam (blok) -> kesan "block dalam block".
// Bbox tetap 1x1x1 karena tepi kubus (strip) tetap di H.
export const GLUE_PANEL_TURUN = 0.12;

// ── durasi animasi hilang (detik). Pemilik: "langsung menghilang" ──────────
export const GLUE_HILANG_DETIK = 0.18;
// Jarak klik untuk menghilangkan Glue. Pemilik: minimal 5 block.
// 1 block = 2 studs -> 5 block = 10 studs. Diberi lega: 7 block = 14 studs.
// Range klik Glue (BLOK; 1 blok = 2 studs). Pemilik minta minimal 5 blok (10
// studs); dinaikkan ke 15 blok (30 studs) karena kamera mode bebas bisa jauh
// (terukur: 25.23 blok saat uji -> klik ditolak pada angka 7).
export const GLUE_KLIK_RANGE_BLOCK = 15;

// warna per lapisan (Claude r2, perkiraan dari foto)
const GLUE_WARNA = {
  panel: '#FFF6C5',
  strip: '#F7F0D3',
  sudut: '#FFFFEA',
  dinding: '#C9C0A0',
  dindingAtas: '#A79E80',
  dindingBawah: '#8C8468',
};

/**
 * Klasifikasi satu muka dari normal satuan: panel (normal sejajar sumbu),
 * strip (satu komponen nol), segitiga sudut (ketiganya terisi).
 */
export function glueJenisMuka(n) {
  const abs = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  const nol = abs.filter((v) => v < 0.01).length;
  return nol === 2 ? 'panel' : nol === 1 ? 'strip' : 'sudut';
}

/**
 * Geometri Glue: polihedron cembung TERTUTUP dengan panel tenggelam.
 *
 * ⚠️ JANGAN menggeser vertex hull untuk menenggelamkan panel (percobaan saya
 * sebelumnya): ConvexGeometry tidak ber-index, jadi satu posisi punya BANYAK
 * salinan. Menggeser hanya salinan yang normalnya sejajar sumbu membuat strip
 * dan segitiga sudut tertinggal di tempat -> CELAH (pemilik: "bolong bolong").
 *
 * CARA YANG BENAR: ambil hull, BUANG muka panel, lalu tutup tiap lubang dengan
 * 4 dinding alur + 1 panel tenggelam yang sudutnya tepat di ring lubang.
 * Bbox TEPAT 1x1x1 blok, terpusat di origin, dan tertutup (uji kedap-air).
 */
export function makeGlueGeometry(THREE, convexGeometryFn) {
  if (typeof convexGeometryFn !== 'function') {
    throw new Error('makeGlueGeometry butuh pembangun hull (ConvexGeometry)');
  }
  const s = GLUE_S, H = 0.5, d = GLUE_PANEL_TURUN;   // setengah blok tepat 0.5
  const pts = [];
  const cocok = (p) => pts.some((q) => Math.abs(q[0]-p[0]) < 1e-9 && Math.abs(q[1]-p[1]) < 1e-9 && Math.abs(q[2]-p[2]) < 1e-9);
  for (const a of [-1, 1]) for (const b of [-s, s]) for (const c of [-s, s]) {
    for (const p of [[a,b,c],[b,a,c],[b,c,a]]) if (!cocok(p)) pts.push(p);
  }
  // ⚠️ SKALA: titik ternormalisasi max |1| -> koordinat terluar WAJIB H (setengah
  // blok), jadi kalikan H. (Versi rusak dulu: bbox 1.760 karena satuan tercampur.)
  const hull = convexGeometryFn(pts.map((p) => new THREE.Vector3(p[0]*H, p[1]*H, p[2]*H)));
  const hp = hull.getAttribute('position');

  const tris = [];            // {p:[v0,v1,v2], n:Vector3}
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), nT = new THREE.Vector3();
  for (let i = 0; i < hp.count; i += 3) {
    vA.fromBufferAttribute(hp, i); vB.fromBufferAttribute(hp, i+1); vC.fromBufferAttribute(hp, i+2);
    nT.subVectors(vB, vA).cross(new THREE.Vector3().subVectors(vC, vA)).normalize();
    const abs = [Math.abs(nT.x), Math.abs(nT.y), Math.abs(nT.z)];
    if (Math.max(...abs) > 0.999) continue;            // muka panel: dibuang, ditutup sendiri
    tris.push({ p: [vA.clone(), vB.clone(), vC.clone()], n: nT.clone() });
  }

  // ── tutup tiap lubang panel dari TEPI LUBANG SEBENARNYA ──────────────
  // ⚠️ JANGAN memakai ring segiempat sejajar sumbu: hull punya potongan sudut
  // (segitiga), jadi ring segiempat menggantung di tepi -> 48 rusuk terbuka
  // (pemilik melihatnya sebagai "bolong bolong"). Yang benar: ambil loop batas
  // lubang dari hull, lalu tiap rusuk loop mendapat SATU dinding yang bertemu
  // di titik panel tenggelam yang sama (watertight).
  const kunciP = (v) => [v.x, v.y, v.z].map((x) => x.toFixed(5)).join(',');
  // kelompokkan tepi batas (dipakai 1 segitiga) per bidang panel
  const batas = new Map();   // bidang -> [tepi]
  const kunciTitik = new Map();  // kunci -> Vector3 asli (untuk rekonstruksi)
  for (const tr of tris) {
    for (let k = 0; k < 3; k++) {
      const a = tr.p[k], b = tr.p[(k + 1) % 3];
      kunciTitik.set(kunciP(a), a); kunciTitik.set(kunciP(b), b);
    }
  }
  const hitungTepi = new Map();
  for (const tr of tris) {
    for (let k = 0; k < 3; k++) {
      const a = kunciP(tr.p[k]), b = kunciP(tr.p[(k + 1) % 3]);
      const r = a < b ? a + '|' + b : b + '|' + a;
      hitungTepi.set(r, (hitungTepi.get(r) || 0) + 1);
    }
  }
  for (const [r, n] of hitungTepi) {
    if (n !== 1) continue;
    const [a, b] = r.split('|');
    const va = kunciTitik.get(a), vb = kunciTitik.get(b);
    if (!va || !vb) continue;
    // bidang = sumbu dengan |koordinat| terbesar & sama untuk kedua titik
    const ax = ['x','y','z'].reduce((best, k) =>
      Math.abs(va[k]) + Math.abs(vb[k]) > Math.abs(va[best]) + Math.abs(vb[best]) ? k : best, 'x');
    const kunciBidang = ax + (va[ax] >= 0 ? '+' : '-');
    if (!batas.has(kunciBidang)) batas.set(kunciBidang, []);
    batas.get(kunciBidang).push([va, vb]);
  }
  const quads = [];
  for (const [bidang, tepi] of batas) {
    const ax = bidang[0], tanda = bidang[1] === '+' ? 1 : -1;
    const wLuar = tanda * H, wDalam = tanda * (H - d);
    // pusat lubang = rata-rata titik tepi (di bidang panel)
    const pusat = new THREE.Vector3();
    for (const [a, b] of tepi) { pusat.add(a); pusat.add(b); }
    pusat.multiplyScalar(1 / (tepi.length * 2));
    pusat[ax] = wDalam;
    // panel: fan dari pusat ke tiap tepi (menutup lubang)
    for (const [a, b] of tepi) {
      const a2 = a.clone(); a2[ax] = wDalam;
      const b2 = b.clone(); b2[ax] = wDalam;
      // panel per tepi = SEGITIGA (pusat, a2, b2) -> dikirim sebagai quad tipis
      // dengan titik ke-4 = pusat lagi? TIDAK: itu membuat rusuk degenerat.
      // Pakai quad (pusat, a2, b2, pusat) hanya jika a2 != b2; lebih baik:
      // segitiga dikirim sebagai (pusat, a2, b2) + (pusat, b2, a2)?? -> gandakan.
      // Solusi bersih: panel per tepi dikirim sebagai DUA segitiga (depan saja).
      quads.push({ p: [pusat.clone(), a2, b2, pusat.clone()], n: new THREE.Vector3(0,0,0).setComponent(['x','y','z'].indexOf(ax), tanda), panel: true, segitiga: true });
      // dinding: tepi luar -> tepi panel (quad)
      const nW = new THREE.Vector3().subVectors(b, a).normalize()
        .cross(new THREE.Vector3().subVectors(a2, a).normalize());
      if (nW.length() > 1e-9) {
        nW.normalize();
        const tengah = a.clone().add(b).multiplyScalar(0.5);
        const kePusat = pusat.clone().sub(tengah); kePusat[ax] = 0;
        if (nW.dot(kePusat) < 0) nW.negate();
        quads.push({
          p: [a.clone(), b.clone(), b2, a2], n: nW.clone(),
          hex: nW.y > 0.5 ? GLUE_WARNA.dindingAtas : nW.y < -0.5 ? GLUE_WARNA.dindingBawah : GLUE_WARNA.dinding,
        });
      }
    }
  }

  // ── warna hull (strip & segitiga sudut) dengan shading ruang tampilan ──
  const shade = (nn) => 1 - 0.09 * Math.max(nn.x, 0) - 0.045 * Math.max(-nn.y, 0);
  const pos = [], col = [];
  const dorong = (titik, warna) => {
    // buang segitiga berluas nol (penyebab rusuk "terbuka" palsu)
    if (titik.length === 3) {
      const cek = new THREE.Vector3().subVectors(titik[1], titik[0])
        .cross(new THREE.Vector3().subVectors(titik[2], titik[0]));
      if (cek.length() < 1e-12) return;
    }
    for (const t of titik) { pos.push(t.x, t.y, t.z); col.push(warna.r, warna.g, warna.b); }
  };
  for (const tr of tris) {
    const jenis = glueJenisMuka(tr.n);
    let c;
    if (jenis === 'strip') {
      const sumbu = [new THREE.Vector3(1,0,0), new THREE.Vector3(0,1,0), new THREE.Vector3(0,0,1)]
        .filter((a) => Math.abs(a.dot(tr.n)) > 0.1);
      const na = sumbu[0].clone().multiplyScalar(Math.sign(tr.n.dot(sumbu[0])) || 1);
      const nb = sumbu[1].clone().multiplyScalar(Math.sign(tr.n.dot(sumbu[1])) || 1);
      const panelCol = (nn) => {
        const c2 = new THREE.Color('#FFF6C5').multiplyScalar(Math.pow(shade(nn), 2.2));
        if (nn.y > 0.99) c2.set('#FFFFEE');
        if (nn.x > 0.5) c2.b *= 0.93;
        if (nn.z > 0.5) c2.multiplyScalar(0.96);
        return c2;
      };
      const keduaSamping = Math.abs(na.y) < 0.01 && Math.abs(nb.y) < 0.01;
      c = panelCol(na).add(panelCol(nb)).multiplyScalar(0.5)
        .lerp(new THREE.Color('#F7F0D3'), keduaSamping ? 0.30 : 0.35);
    } else {
      c = new THREE.Color(GLUE_WARNA.sudut).multiplyScalar(Math.pow(shade(tr.n), 2.2));
      if (tr.n.y > 0) c.lerp(new THREE.Color('#FFFFEE'), 0.5);
    }
    dorong(tr.p, c);
  }
  for (const q of quads) {
    let c = new THREE.Color(q.hex);
    if (q.panel) {
      c.multiplyScalar(Math.pow(shade(q.n), 2.2));
      if (q.n.y > 0.99) c.set('#FFFFEE');
      if (q.n.x > 0.5) c.b *= 0.93;
      if (q.n.z > 0.5) c.multiplyScalar(0.96);
    }
    // winding CCW menghadap keluar (konvensi Three.js)
    const p = q.p;
    const nGeo = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0]));
    let titik;
    if (q.segitiga) {
      // hanya SATU segitiga, tanpa rusuk degenerat ke titik ke-4
      titik = nGeo.dot(q.n) >= 0 ? [p[0], p[1], p[2]] : [p[0], p[2], p[1]];
    } else {
      titik = nGeo.dot(q.n) >= 0 ? [p[0], p[1], p[2], p[0], p[2], p[3]] : [p[0], p[3], p[2], p[0], p[2], p[1]];
    }
    dorong(titik, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  return geo;
}

/** Material Glue (vertex color unlit, pola cake). */
export function makeGlueMaterials(THREE) {
  return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
}

/** State Glue di userData (idempoten). */
function stOf(block) {
  if (!block.userData.glue) block.userData.glue = { hilang: false, mulaiMs: 0 };
  return block.userData.glue;
}

/**
 * Cat Glue. Warna disimpan di userData.glue.warna (bukan hanya di material),
 * supaya undo/redo bisa memulihkannya penuh setelah blok dibangun ulang.
 */
export function paintGlue(THREE, block, hex) {
  if (!block || !hex) return false;
  const st = stOf(block);
  st.warna = hex;
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  mats.forEach((m) => {
    if (!m) return;
    m.userData = m.userData || {};
    m.userData.paintColor = hex;
    if (m.color) m.color.set(hex);
  });
  return true;
}

export function attachGlueParts(THREE, block, convexGeometryFn) {
  if (!block || !block.userData) return null;
  block.userData.isGlue = true;
  block.userData.isBlock = true;
  const st = stOf(block);
  if (block.geometry && !block.geometry.userData.glueGeo && typeof convexGeometryFn === 'function') {
    const g = makeGlueGeometry(THREE, convexGeometryFn);
    g.userData.glueGeo = true;
    block.geometry = g;
  }
  return block;
}

/**
 * Mulai "hilang" (SEKALI SAJA). Idempoten: panggilan berikutnya diabaikan,
 * jadi sinyal ON berulang atau klik berkali-kali tidak memicu dua kali.
 * @param {object} o { now?: ms, durasiMs?: number }
 * @returns {boolean} true bila BARU mulai hilang
 */
export function mulaiHilangGlue(THREE, block, o = {}) {
  if (!block || !block.userData) return false;
  const st = stOf(block);
  if (st.hilang) return false;             // sudah pernah hilang -> sekali pakai
  st.hilang = true;
  st.mulaiMs = typeof o.now === 'number' ? o.now : Date.now();
  st.durasiMs = typeof o.durasiMs === 'number' ? o.durasiMs : GLUE_HILANG_DETIK * 1000;
  // collision & efek fisik dihapus INSTAN, visual LANGSUNG hilang (tanpa mengecil)
  block.userData.glueHilang = true;
  block.visible = false;
  return true;
}

/**
 * Dipanggil tiap frame: animasi mengecil + memudar, lalu DISEMBUNYIKAN.
 * @returns {'hilang'|'memudar'|false}
 */
export function stepGlue(THREE, block, now) {
  if (!block || !block.userData || !block.userData.isGlue) return false;
  const st = stOf(block);
  if (!st.hilang) return false;
  const t = typeof now === 'number' ? now : Date.now();
  // ⚠️ PERMINTAAN PEMILIK 2026-12-15: "kenapa gak memanggil fungsi delete pada
  // glue?" -> Glue WAJIB benar-benar DIHAPUS lewat jalur delete app
  // (deleteBlockByVoid: keluar dari blocks, binding, outline, rapier), bukan
  // hanya disembunyikan. app menyediakan fungsi itu di block.userData.__hapusGlue.
  if (typeof st.__hapus === 'function') {
    const fn = st.__hapus;
    st.__hapus = null;               // sekali pakai
    try { fn(block); } catch (e) { block.visible = false; }
    return 'dihapus';
  }
  block.visible = false;             // cadangan bila app belum memasang fungsi
  return 'hilang';
}

/** Penanda port (hanya saat tool Binding aktif) - titik kecil di panel atas. */
export function setGluePortVisible(THREE, block, tampil) {
  if (!block || !block.userData) return;
  const st = stOf(block);
  if (!tampil) {
    if (st.port && st.port.parent) st.port.parent.remove(st.port);
    st.port = null;
    return;
  }
  if (st.port) return;
  const geo = new THREE.SphereGeometry(0.06, 10, 8);
  const mat = new THREE.MeshBasicMaterial({ color: 0xFFD24A, toneMapped: false });
  const port = new THREE.Mesh(geo, mat);
  port.position.set(0, NSI_GLUE_SIZE[1] / 2, 0);
  port.userData.isPort = true;
  block.add(port);
  st.port = port;
}

export const GLUE_BUILD_ID = 'glue-fase1';
