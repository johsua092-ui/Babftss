// bots.js - NSI bot: Dummy Bot dan Smart Bot (permintaan pemilik 2026-12-17).
//
// ATURAN PEMILIK:
//  - Tombol induk "Bot" (di atas "Player") berisi: Clear All Bot,
//    Summon Dummy Bot, Summon Smart Bot.
//  - Nama tampil di atas kepala: "Bot 1", "Bot 2", ...
//  - DUMMY: hanya diam / jalan-jalan kecil / lari-larian / lompat-lompat
//    (diatur user), SUMMON TANPA BATAS, TIDAK BISA BUILD sama sekali.
//  - SMART: MAKSIMAL 6 (tidak boleh lebih). Bila bug membuat 7+, pengaman
//    WAJIB menghapus kelebihannya dan menstabilkan jadi 6. Smart bot punya
//    akses tool/blok/NSI untuk build (ditingkatkan seiring waktu).
//  - Skin bot: default Roblox ATAU ganti dengan username Roblox (sistem yang
//    sudah ada).
//
// Modul ini murni logika (mudah diuji di Node); app memasangkan mesh + DOM.

// REVISI ATASAN (2026-12-17): Smart Bot maksimal 6, BUKAN 7 ("nanti diperkirakan
// ada aturan yang bertabrakan dari sini"). Semua logika, pengaman, dan UI
// membaca konstanta ini - jangan menulis angka 6/7 di tempat lain.
export const BOT_MAKS_SMART = 6;

// Mode yang bisa diatur user (Dummy & Smart sama-sama bisa gerak).
export const BOT_MODES = ['diam', 'jalan', 'lari', 'lompat'];

export const BOT_MODE_LABEL = {
  diam: 'Diam di tempat',
  jalan: 'Jalan-jalan kecil',
  lari: 'Lari-larian',
  lompat: 'Lompat-lompat',
};

const st = {
  daftar: [],        // { id, jenis: 'dummy'|'smart', nama, mode, skin, data }
  urutan: 0,
};

/** Semua bot saat ini (salinan dangkal). */
export function daftarBot() {
  return st.daftar.slice();
}

export function jumlahBot(jenis) {
  return st.daftar.filter((b) => !jenis || b.jenis === jenis).length;
}

/**
 * Summon bot.
 * @param {'dummy'|'smart'} jenis
 * @param {{mode?:string, skin?:object, data?:object}} opsi
 * @returns {{ok:boolean, bot?:object, alasan?:string}}
 */
export function summonBot(jenis, opsi = {}) {
  if (jenis !== 'dummy' && jenis !== 'smart') return { ok: false, alasan: 'jenis tidak dikenal' };
  // ATURAN MUTLAK: Smart Bot maksimal BOT_MAKS_SMART.
  if (jenis === 'smart' && jumlahBot('smart') >= BOT_MAKS_SMART) {
    pengamanSmart();
    return { ok: false, alasan: 'Smart Bot sudah maksimal ' + BOT_MAKS_SMART };
  }
  // ATURAN PEMILIK (2026-12-17): state DEFAULT bot = "diam". Dilarang keras
  // memaksa mode lain saat summon.
  const mode = BOT_MODES.indexOf(opsi.mode) >= 0 ? opsi.mode : 'diam';
  // NOMOR PER JENIS, TERPISAH, DAN MENGISI KEKOSONGAN (permintaan pemilik):
  // Dummy 1,2 lalu Smart -> Smart 1 (bukan 3); hapus Smart 1 lalu summon ->
  // kembali Smart 1 (bukan Smart 4).
  const terpakai = new Set(st.daftar.filter((b) => b.jenis === jenis).map((b) => b.nomor));
  let nomor = 1;
  while (terpakai.has(nomor)) nomor += 1;
  st.urutan += 1;
  const bot = {
    id: 'bot_' + st.urutan,
    jenis,
    nomor,
    nama: (jenis === 'smart' ? 'Smart Bot ' : 'Dummy Bot ') + nomor,
    mode,
    skin: opsi.skin || { jenis: 'default' },
    data: opsi.data || {},
  };
  // CATATAN (Claude r2 menyarankan Object.freeze): freeze PENUH ditolak karena
  // setModeBot/setSkinBot memang boleh mengubah mode & skin (terukur:
  // TypeError 'Cannot assign to read only property mode'). Yang dikunci adalah
  // SUMBER kebenaran build: bolehBuild hanya membaca `jenis`, dan field
  // `bisaBuild` yang bisa dimutasi sudah DIHAPUS.
  st.daftar.push(bot);
  return { ok: true, bot };
}

/**
 * PENGAMAN Smart Bot: bila kondisi aneh/bug membuat Smart Bot > BOT_MAKS_SMART,
 * hapus kelebihannya dan stabilkan.
 * @returns {string[]} ID bot yang dihapus (Claude r2: dulu hanya jumlah sehingga
 *   pemanggil tidak tahu mesh mana yang harus dibersihkan -> bot hantu)
 */
export function pengamanSmart() {
  const smart = st.daftar.filter((b) => b.jenis === 'smart');
  if (smart.length <= BOT_MAKS_SMART) return [];
  // pertahankan yang paling awal di-summon
  const dibuang = smart.slice(BOT_MAKS_SMART).map((b) => b.id);
  const set = new Set(dibuang);
  st.daftar = st.daftar.filter((b) => !set.has(b.id));
  return dibuang;
}

/** Hapus satu bot (nomornya bebas lagi dan bisa terpakai summon berikutnya). */
export function hapusBot(id) {
  const sebelum = st.daftar.length;
  st.daftar = st.daftar.filter((b) => b.id !== id);
  return sebelum !== st.daftar.length;
}

/** Hapus satu bot beserta mesh-nya lewat callback app (bila diberikan). */
export function hapusBotDiDunia(id, hapusMesh) {
  const ok = hapusBot(id);
  if (ok && typeof hapusMesh === 'function') { try { hapusMesh(id); } catch (e) {} }
  return ok;
}

/** Clear All Bot (app menampilkan konfirmasi dulu). */
export function hapusSemuaBot() {
  const n = st.daftar.length;
  st.daftar = [];
  // JANGAN reset st.urutan: ID bot_N tidak boleh dipakai ulang - bila
  // pembersihan mesh tidak tuntas, bot BARU akan memakai mesh LAMA
  // (terverifikasi dari review Claude).
  return n;
}

/** Ubah mode gerak satu bot. */
export function setModeBot(id, mode) {
  if (BOT_MODES.indexOf(mode) < 0) return false;
  const b = st.daftar.find((x) => x.id === id);
  if (!b) return false;
  b.mode = mode;
  return true;
}

/** Ubah skin bot (default Roblox atau username). */
export function setSkinBot(id, skin) {
  const b = st.daftar.find((x) => x.id === id);
  if (!b) return false;
  b.skin = skin || { jenis: 'default' };
  return true;
}

/**
 * Apakah bot ini boleh melakukan aksi build.
 * Dummy: TIDAK PERNAH. Smart: YA.
 */
export function bolehBuild(bot) {
  // SATU sumber kebenaran: jenis bot. (Dulu juga membaca field bisaBuild yang
  // bisa dimutasi dari luar - dua sumber kebenaran.)
  return !!(bot && bot.jenis === 'smart');
}

/**
 * Tentukan input gerak bot per frame dari mode-nya.
 * @param {number} waktu detik sejak bot dibuat
 * @returns {{w:boolean, shift:boolean, space:boolean}}
 */
export function inputBot(bot, waktu) {
  const kosong = { w: false, shift: false, space: false };
  if (!bot) return kosong;
  const fase = Math.sin((waktu || 0) * 2);
  if (bot.mode === 'jalan') return { w: fase > 0, shift: false, space: false };
  if (bot.mode === 'lari') return { w: fase > 0, shift: true, space: false };
  if (bot.mode === 'lompat') return { w: fase > 0, shift: false, space: fase > 0.6 };
  return kosong;   // diam
}

// ══ SISTEM PENGAWAS JARAK BOT (perintah atasan lewat pemilik, 2026-12-17) ══
// Semua bot (Dummy & Smart) WAJIB tetap dalam jangkauan maksimal 30 blok dari
// player (1 blok = 2 studs). Bila terlalu jauh sistem MEMAKSA mendekat; bila
// terlalu dekat sistem MEMAKSA menjauh; di antaranya bot bebas (jalur acak).
export const BOT_JARAK_MAKS_BLOK = 30;
export const BOT_JARAK_MIN_BLOK = 3;     // "terlalu dekat" -> dipaksa menjauh

/**
 * Putuskan arah gerak bot terhadap player.
 * @param {{x:number,z:number}} posBot
 * @param {{x:number,z:number}} posPlayer
 * @returns {{aksi:'mendekat'|'menjauh'|'bebas', jarak:number, arah:{x:number,z:number}}}
 */
export function arahJagaJarak(posBot, posPlayer, jarakMaks = BOT_JARAK_MAKS_BLOK, jarakMin = BOT_JARAK_MIN_BLOK) {
  const dx = posPlayer.x - posBot.x;
  const dz = posPlayer.z - posBot.z;
  const jarak = Math.hypot(dx, dz);
  const kePlayer = jarak > 1e-6 ? { x: dx / jarak, z: dz / jarak } : { x: 1, z: 0 };
  if (jarak > jarakMaks) return { aksi: 'mendekat', jarak, arah: kePlayer };
  if (jarak < jarakMin) return { aksi: 'menjauh', jarak, arah: { x: -kePlayer.x, z: -kePlayer.z } };
  return { aksi: 'bebas', jarak, arah: { x: 0, z: 0 } };
}

// ══ HISTERESIS + DETEKSI MACET + SNAP (Tahap 2 review Claude, 2026-12-17) ══
// Getar di batas: di 30.01 bot "mendekat", lalu 29.9 "bebas" dan jalur acak
// mendorongnya keluar lagi. Beri penyangga 2 blok pada aksi SEBELUMNYA.
export const BOT_HISTERESIS = 2;

/**
 * Arah jaga jarak DENGAN histeresis.
 * @param {{x,z}} posBot
 * @param {{x,z}} posPlayer
 * @param {'mendekat'|'menjauh'|null} aksiSebelumnya
 */
export function arahJagaJarakHisteresis(posBot, posPlayer, aksiSebelumnya, jarakMaks = BOT_JARAK_MAKS_BLOK, jarakMin = BOT_JARAK_MIN_BLOK) {
  const maks = aksiSebelumnya === 'mendekat' ? jarakMaks - BOT_HISTERESIS : jarakMaks;
  const min = aksiSebelumnya === 'menjauh' ? jarakMin + BOT_HISTERESIS : jarakMin;
  const r = arahJagaJarak(posBot, posPlayer, maks, min);
  // tetap lanjutkan aksi sebelumnya sampai benar-benar masuk batas longgar
  if (aksiSebelumnya === 'mendekat' && r.jarak > maks) return { ...r, aksi: 'mendekat' };
  if (aksiSebelumnya === 'menjauh' && r.jarak < min) return { ...r, aksi: 'menjauh' };
  return r;
}

/**
 * Deteksi macet: bot DIPAKSA bergerak tetapi tidak berpindah berarti.
 * @param {{x:number,z:number}} posSekarang
 * @param {{x:number,z:number}} posTerakhir posisi saat pemeriksaan terakhir
 * @param {number} detik lama sejak pemeriksaan terakhir
 * @returns {boolean} true bila macet (butuh snap)
 */
export function deteksiMacet(posSekarang, posTerakhir, detik, eps = 0.15) {
  if (!posTerakhir || (detik || 0) < 1) return false;
  const d = Math.hypot(posSekarang.x - posTerakhir.x, posSekarang.z - posTerakhir.z);
  // butuh gerak minimal ~ satu langkah bot per detik
  return d < eps;
}

/**
 * Snap ke titik bebas di cincin dekat player (4..25 blok) saat macet atau
 * saat player terbang/teleport jauh (jarak > 2x maks).
 */
export function titikSnapBot(posPlayer, sudut, jarakMin = 4, jarakMaks = 25) {
  const j = Math.max(jarakMin, Math.min(jarakMaks, (jarakMin + jarakMaks) / 2));
  const a = (sudut || 0);
  return { x: posPlayer.x + Math.cos(a) * j, z: posPlayer.z + Math.sin(a) * j };
}

/**
 * Arah jalur acak deterministik untuk bot saat 'bebas'. * Arah BERGANTI diskret tiap +-0.67 dtk dari hash(id, segmen), DAN ada JEDA:
 * permintaan pemilik 2026-12-17 "gak sering sering gerak, lah ini gerak terus
 * terusan" -> bot jalan sebentar (2 segmen) lalu berhenti (1 segmen).
 */
export function arahAcakBot(id, waktu) {
  const benih = String(id || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const segmen = Math.floor((waktu || 0) * 1.5);
  // pola 3 segmen: jalan, jalan, BERHENTI
  if (((segmen + benih) % 3) === 2) return { x: 0, z: 0 };
  let h = (benih * 2654435761 + Math.floor(segmen / 3) * 40503) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  const a = (h % 6283) / 1000;               // 0..2pi
  return { x: Math.cos(a), z: Math.sin(a) };
}

// ══ VALIDASI BUILD BOT (Tahap 1 review Claude, 2026-12-17) ══
// KEPUTUSAN PEMILIK: bot HANYA boleh build dalam radius 30 blok dari player -
// tidak bisa lebih jauh (dilarang). Semua jalur build WAJIB lewat sini.
export const BOT_BUILD_JARAK_MAKS = BOT_JARAK_MAKS_BLOK;   // 30 blok
export const BOT_BUILD_BATAS_DUNIA = 250;                  // sama dengan grid app
export const BOT_BUILD_ANGGARAN_TUGAS = 200;               // blok per tugas
export const BOT_BUILD_LAJU_MAKS = 10;                     // blok per detik per bot

/**
 * Validasi SATU blok yang akan dipasang bot.
 * @param {{slug:string,x:number,y:number,z:number}} t
 * @param {{posPlayer:{x,z}, posMakhluk?:Array<{x,z}>, batasDunia?:number, jarakMaks?:number, jumlahTugas?:number}} ctx
 * @returns {{ok:boolean, alasan?:string, t?:object}}
 */
export function validasiBlokBot(t, ctx = {}) {
  const slug = t && t.slug;
  if (!slug || typeof slug !== 'string') return { ok: false, alasan: 'slug tidak valid' };
  const x = Math.round(Number(t.x) || 0), y = Math.round(Number(t.y) || 0), z = Math.round(Number(t.z) || 0);
  if (![t.x, t.y, t.z].every((v) => Number.isFinite(Number(v)))) return { ok: false, alasan: 'koordinat tidak valid' };
  const batas = ctx.batasDunia || BOT_BUILD_BATAS_DUNIA;
  if (Math.abs(x) > batas || Math.abs(z) > batas || y < 0 || y > 400) return { ok: false, alasan: 'di luar batas dunia' };
  if (ctx.posPlayer) {
    const j = Math.hypot(x - ctx.posPlayer.x, z - ctx.posPlayer.z);
    const maks = ctx.jarakMaks || BOT_BUILD_JARAK_MAKS;
    if (j > maks) return { ok: false, alasan: 'terlalu jauh dari player (' + j.toFixed(1) + ' > ' + maks + ' blok)' };
  }
  // jangan menaruh blok di sel yang ditempati makhluk (player/bot) -> bisa menjebak
  for (const m of (ctx.posMakhluk || [])) {
    if (Math.abs(x - m.x) <= 0.75 && Math.abs(z - m.z) <= 0.75) return { ok: false, alasan: 'ada player/bot di lokasi itu' };
  }
  if ((ctx.jumlahTugas || 0) >= (ctx.anggaran || BOT_BUILD_ANGGARAN_TUGAS)) return { ok: false, alasan: 'anggaran blok tugas habis' };
  return { ok: true, t: { slug, x, y, z } };
}

/**
 * Validasi SELURUH daftar blok (transaksi: semua valid atau tidak ada yang
 * dipasang). Ini yang menjamin template tidak terpasang setengah jadi.
 */
export function validasiRencanaBuild(daftar, ctx = {}) {
  const anggaran = ctx.anggaran || BOT_BUILD_ANGGARAN_TUGAS;
  if ((daftar || []).length > anggaran) return { ok: false, alasan: 'melebihi anggaran tugas (' + daftar.length + ' > ' + anggaran + ')', blok: [] };
  const blok = [];
  for (let i = 0; i < (daftar || []).length; i++) {
    const r = validasiBlokBot(daftar[i], { ...ctx, jumlahTugas: i });
    if (!r.ok) return { ok: false, alasan: 'blok ke-' + i + ': ' + r.alasan, blok: [] };
    blok.push(r.t);
  }
  return { ok: true, blok };
}

// ══ 4 TEMPLATE BUILD CEPAT - KHUSUS SMART BOT (permintaan pemilik 2026-12-17) ══
// Setiap template = daftar blok { slug, dx, dy, dz } relatif titik build.
// SEMUA slug WAJIB ada di BLOCK_LIBRARY (dicek test) - jangan mengarang.
// Dummy Bot TIDAK boleh memakai template ini (dikunci bolehBuild).
// DESAIN BARU (permintaan pemilik 2026-12-17: template lama "jelek", minta
// saran Claude): tema "Istana Mini" - tiap template punya kontras material,
// titik fokus, siluet berbeda, dan hiasan kecil di atas. Maks 15 blok.
export const BOT_TEMPLATES = [
  {
    key: 'gapura_emas', nama: 'Gapura Emas',
    ket: 'gerbang marmer, palang emas, obor dan bendera di atasnya',
    blok: [
      // tiang kiri & kanan (marmer, tinggi 3)
      ...[0, 1, 2].flatMap((dy) => [
        { slug: 'marble_block', dx: -2, dy, dz: 0 },
        { slug: 'marble_block', dx: 2, dy, dz: 0 },
      ]),
      // palang emas
      ...[-2, -1, 0, 1, 2].map((dx) => ({ slug: 'gold_block', dx, dy: 3, dz: 0 })),
      // hiasan atas
      { slug: 'torch', dx: -2, dy: 4, dz: 0 },
      { slug: 'torch', dx: 2, dy: 4, dz: 0 },
      { slug: 'flag', dx: 0, dy: 4, dz: 0 },
    ],
  },
  {
    key: 'menara_pengintai', nama: 'Menara Pengintai',
    ket: 'menara bata dengan dek kayu berbentuk plus, 4 lampu dan bendera',
    blok: [
      { slug: 'brick_block', dx: 0, dy: 0, dz: 0 },
      { slug: 'brick_block', dx: 0, dy: 1, dz: 0 },
      { slug: 'brick_block', dx: 0, dy: 2, dz: 0 },
      { slug: 'wood_block', dx: 0, dy: 3, dz: 0 },
      { slug: 'wood_block', dx: -1, dy: 3, dz: 0 },
      { slug: 'wood_block', dx: 1, dy: 3, dz: 0 },
      { slug: 'wood_block', dx: 0, dy: 3, dz: -1 },
      { slug: 'wood_block', dx: 0, dy: 3, dz: 1 },
      { slug: 'lamp', dx: -1, dy: 4, dz: 0 },
      { slug: 'lamp', dx: 1, dy: 4, dz: 0 },
      { slug: 'lamp', dx: 0, dy: 4, dz: -1 },
      { slug: 'lamp', dx: 0, dy: 4, dz: 1 },
      { slug: 'flag', dx: 0, dy: 4, dz: 0 },
    ],
  },
  {
    key: 'tangga_harta', nama: 'Tangga Harta Karun',
    ket: '5 anak tangga menuju panggung marmer berisi peti langka dan obor',
    blok: [
      { slug: 'step', dx: 0, dy: 0, dz: 0 },
      { slug: 'step', dx: 0, dy: 1, dz: 1 },
      { slug: 'step', dx: 0, dy: 2, dz: 2 },
      { slug: 'step', dx: 0, dy: 3, dz: 3 },
      { slug: 'step', dx: 0, dy: 4, dz: 4 },
      { slug: 'marble_block', dx: -1, dy: 4, dz: 5 },
      { slug: 'marble_block', dx: 0, dy: 4, dz: 5 },
      { slug: 'marble_block', dx: 1, dy: 4, dz: 5 },
      { slug: 'torch', dx: -1, dy: 5, dz: 5 },
      { slug: 'torch', dx: 1, dy: 5, dz: 5 },
      { slug: 'rare_chest', dx: 0, dy: 5, dz: 5 },
    ],
  },
  {
    key: 'singgasana_api', nama: 'Singgasana Api',
    ket: 'singgasana di atas panggung obsidian, dikelilingi 4 obor',
    blok: [
      ...[-1, 0, 1].flatMap((dx) =>
        [-1, 0, 1].map((dz) => ({ slug: 'obsidian_block', dx, dy: 0, dz }))),
      { slug: 'throne', dx: 0, dy: 1, dz: 0 },
      { slug: 'torch', dx: -1, dy: 1, dz: -1 },
      { slug: 'torch', dx: 1, dy: 1, dz: -1 },
      { slug: 'torch', dx: -1, dy: 1, dz: 1 },
      { slug: 'torch', dx: 1, dy: 1, dz: 1 },
    ],
  },
];

/** Template berdasarkan key (undefined bila tidak ada). */
export function getBotTemplate(key) {
  return BOT_TEMPLATES.find((x) => x.key === key) || null;
}

/**
 * Daftar blok absolut untuk sebuah template.
 * @returns {Array<{slug:string,x:number,y:number,z:number}>|null}
 */
export function blokTemplate(key, x, y, z) {
  const t = getBotTemplate(key);
  if (!t) return null;
  return t.blok.map((b) => ({ slug: b.slug, x: x + b.dx, y: y + b.dy, z: z + b.dz }));
}

/** Hanya untuk test: reset keadaan modul. */
export function _reset() {
  st.daftar = [];
  st.urutan = 0;
}

/** Hanya untuk test: menyuntik bot langsung (simulasi kondisi aneh/bug). */
export function _inject(bot) {
  st.daftar.push(bot);
}

// ══ ANTREAN TUGAS BUILD BERTAHAP (konsultasi Claude, 2026-12-17) ══
// Pemilik: "harusnya ada animasi yang masuk akal dia ngebuild satu persatu,
// bukannya sebuah build langsung spawn di sekitarnya". Blok dipasang SATU per
// interval, urut BAWAH -> ATAS (bangunan tumbuh dari tanah), lewat satu
// pengeksekusi. Struktur ini juga fondasi Task queue untuk decide() nanti.
export const BOT_BUILD_INTERVAL = 0.3;   // detik per blok
export const BOT_TUGAS_MAKS = 3;         // antrean per bot
let _tugasSeq = 0;
const _antrean = new Map();              // botId -> { aktif, menunggu: [] }

function _tugasBot(id) {
  if (!_antrean.has(id)) _antrean.set(id, { aktif: null, menunggu: [] });
  return _antrean.get(id);
}

/**
 * Buat Task build untuk satu bot.
 * @param {string} botId
 * @param {Array<{slug:string,x:number,y:number,z:number}>} blok sudah tervalidasi
 * @param {string} label nama tampilan
 * @returns {{ok:boolean, tugas?:object, alasan?:string}}
 */
export function buatTugasBuild(botId, blok, label = 'build') {
  const a = _tugasBot(botId);
  if (a.menunggu.length + (a.aktif ? 1 : 0) >= BOT_TUGAS_MAKS) return { ok: false, alasan: 'antrean penuh' };
  // bawah ke atas, lalu x lalu z: bangunan tumbuh dari tanah secara wajar
  const urut = (blok || []).slice().sort((p, q) => (p.y - q.y) || (p.x - q.x) || (p.z - q.z));
  if (!urut.length) return { ok: false, alasan: 'tidak ada blok' };
  _tugasSeq += 1;
  const tugas = {
    id: 'tugas_' + _tugasSeq,
    tipe: 'build',
    botId,
    label,
    status: 'menunggu',        // menunggu|membangun|selesai|gagal|batal
    alasan: null,
    param: { blok: urut },
    kemajuan: { i: 0, sukses: 0, gagal: 0, sisaWaktu: 0 },
  };
  a.menunggu.push(tugas);
  return { ok: true, tugas };
}

/** Ambil tugas aktif (atau mulai yang berikutnya). null bila tidak ada. */
export function tugasAktifBot(botId) {
  const a = _tugasBot(botId);
  // Tugas yang sudah SELESAI/GAGAL/BATAL WAJIB dilepas - dulu tetap "aktif"
  // sehingga pengeksekusi terus memajukannya (terukur i: 385 dari total 13).
  if (a.aktif && (a.aktif.status === 'selesai' || a.aktif.status === 'gagal' || a.aktif.status === 'batal')) a.aktif = null;
  if (!a.aktif && a.menunggu.length) { a.aktif = a.menunggu.shift(); a.aktif.status = 'membangun'; }
  return a.aktif;
}

/** Blok berikutnya yang akan dipasang (null bila tugas selesai).
 *  Memakai blok FINAL (hasil perencanaan lokasi) bila sudah ada - dulu
 *  pengeksekusi tetap memakai blok MENTAH sehingga build kedua bertumpuk. */
export function blokTugasBerikut(tugas) {
  if (!tugas) return null;
  const blok = tugas.param.blokFinal || tugas.param.blok;
  return blok[tugas.kemajuan.i] || null;
}

/**
 * Catat hasil pemasangan satu blok.
 * @param {object} tugas
 * @param {boolean} berhasil
 */
export function majukanTugas(tugas, berhasil) {
  if (!tugas) return null;
  tugas.kemajuan.i += 1;
  if (berhasil) tugas.kemajuan.sukses += 1; else tugas.kemajuan.gagal += 1;
  if (tugas.kemajuan.i >= tugas.param.blok.length) {
    tugas.status = tugas.kemajuan.gagal === 0 ? 'selesai' : 'gagal';
    tugas.alasan = tugas.kemajuan.gagal ? (tugas.kemajuan.gagal + ' blok gagal') : null;
  }
  return tugas.status;
}

/** Batalkan tugas aktif + antrean bot (saat bot dihapus / Clear All / tombol batal). */
export function batalkanTugasBot(botId) {
  const a = _tugasBot(botId);
  const n = a.menunggu.length + (a.aktif ? 1 : 0);
  if (a.aktif) { a.aktif.status = 'batal'; a.aktif.alasan = 'dibatalkan'; }
  for (const t of a.menunggu) { t.status = 'batal'; t.alasan = 'dibatalkan'; }
  a.aktif = null;
  a.menunggu = [];
  return n;
}

/** Ringkasan antrean untuk panel/debug. */
export function ringkasTugasBot(botId) {
  const a = _tugasBot(botId);
  return {
    aktif: a.aktif ? {
      id: a.aktif.id, label: a.aktif.label, status: a.aktif.status,
      i: a.aktif.kemajuan.i, total: a.aktif.param.blok.length,
      // diagnosa fase menuju
      titikBerdiri: a.aktif.titikBerdiri || null, sudahDiTitik: !!a.aktif.sudahDiTitik,
      situs: a.aktif.param.situs ? [a.aktif.param.situs.cx, a.aktif.param.situs.cz] : null,
    } : null,
    menunggu: a.menunggu.length,
  };
}

/** Hanya untuk test: kosongkan seluruh antrean. */
export function _resetTugas() {
  _antrean.clear();
  _tugasSeq = 0;
}

// ══ PENEMPATAN CERDAS: JARAK AMAN + PETA AREA TERPAKAI (Claude, 2026-12-18) ══
// KEPUTUSAN PEMILIK: bot TIDAK BOLEH menolak build karena terlalu dekat/jauh.
// Sistem mengambil jarak aman sendiri, menandai area yang sudah dipakai, lalu
// mencari tempat kosong. Penolakan hanya untuk yang mustahil (slug/angka).
export const BOT_BUILD_CINCIN_MAKS = 24;         // situs maks dari player (blok)
export const BOT_AMAN_MIN = 6, BOT_AMAN_MAKS = 24; // zona berdiri bot (blok)
const R_CARI = 45;                               // jari-jari dasar pencarian

let _off = null, _offR = 0;
// Offset diurut jarak. Jari-jari diperluas bila anchor jauh dari player:
// dengan R tetap 45, target 100 blok tidak pernah bisa dicari sampai 24 blok
// (terukur: terdekat hanya 55). Dibatasi 120 supaya tetap murah.
function offsetUrut(r = R_CARI) {
  const rr = Math.max(R_CARI, Math.min(120, Math.ceil(r)));
  if (_off && _offR >= rr) return _off;
  _offR = rr;
  _off = [];
  for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) {
    const d2 = dx * dx + dz * dz;
    if (d2 <= rr * rr) _off.push({ dx, dz, d2 });
  }
  _off.sort((a, b) => a.d2 - b.d2);
  return _off;
}

/**
 * Peta kolom area terpakai: "x,z" -> y teratas.
 * @param {Array<{minX,maxX,minZ,maxZ,maxY}>} kotak dari blok NYATA
 * @param {Array<{minX,maxX,minZ,maxZ}>} reservasi dari tugas lain yang belum selesai
 */
export function bangunPeta(kotak, reservasi = []) {
  const peta = new Map();
  const tandai = (k, top) => {
    const x0 = Math.floor(k.minX + 0.5 + 1e-6), x1 = Math.ceil(k.maxX - 0.5 - 1e-6);
    const z0 = Math.floor(k.minZ + 0.5 + 1e-6), z1 = Math.ceil(k.maxZ - 0.5 - 1e-6);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const key = x + ',' + z;
      if (!(peta.get(key) >= top)) peta.set(key, top);
    }
  };
  for (const k of kotak) tandai(k, k.maxY);
  for (const r of reservasi) tandai(r, Infinity);   // reservasi tidak boleh ditumpuki
  return peta;
}

/** Footprint (segi empat sel) dari daftar blok absolut. */
export function footprintDari(blok) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity;
  for (const b of blok) {
    const cx = Math.round(b.x), cz = Math.round(b.z);
    x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); z0 = Math.min(z0, cz); z1 = Math.max(z1, cz);
    y0 = Math.min(y0, b.y);
  }
  const cx = Math.round((x0 + x1) / 2), cz = Math.round((z0 + z1) / 2);
  return { cx, cz, rx0: x0 - cx, rx1: x1 - cx, rz0: z0 - cz, rz1: z1 - cz, yMin: y0 };
}

function cekRect(peta, ccx, ccz, fp, margin, tumpuk) {
  let top = -Infinity;
  for (let x = ccx + fp.rx0 - margin; x <= ccx + fp.rx1 + margin; x++) {
    for (let z = ccz + fp.rz0 - margin; z <= ccz + fp.rz1 + margin; z++) {
      const t = peta.get(x + ',' + z);
      if (t === undefined) continue;
      if (!tumpuk || !Number.isFinite(t)) return null;
      top = Math.max(top, t);
    }
  }
  return { top };
}

/** Cari pusat footprint kosong terdekat dari anchor. */
export function cariTempatKosong(a) {
  const { fp, anchor, peta, posPlayer, posMakhluk = [], batasDunia, margin, maks, tumpuk = false, tanahDi } = a;
  const ax = Math.round(anchor.x), az = Math.round(anchor.z);
  // jari-jari cukup untuk menjangkau zona di sekitar player dari anchor
  const perlu = posPlayer ? Math.hypot(ax - posPlayer.x, az - posPlayer.z) + (maks || 0) + 3 : R_CARI;
  for (const o of offsetUrut(perlu)) {
    const ccx = ax + o.dx, ccz = az + o.dz;
    if (Math.abs(ccx + fp.rx0) > batasDunia || Math.abs(ccx + fp.rx1) > batasDunia ||
        Math.abs(ccz + fp.rz0) > batasDunia || Math.abs(ccz + fp.rz1) > batasDunia) continue;
    if (posPlayer && Math.hypot(ccx - posPlayer.x, ccz - posPlayer.z) > maks) continue;
    let bentrok = false;
    for (const m of posMakhluk) {
      if (m.x >= ccx + fp.rx0 - 1.5 && m.x <= ccx + fp.rx1 + 1.5 &&
          m.z >= ccz + fp.rz0 - 1.5 && m.z <= ccz + fp.rz1 + 1.5) { bentrok = true; break; }
    }
    if (bentrok) continue;
    const c = cekRect(peta, ccx, ccz, fp, margin, tumpuk);
    if (!c) continue;
    let tanah = null;
    if (tanahDi && !tumpuk) { tanah = tanahDi(ccx, ccz); if (tanah == null) continue; }
    return { ccx, ccz, top: c.top, tanah };
  }
  return null;
}

/**
 * Rencanakan lokasi final blok: TIDAK PERNAH menolak karena lokasi.
 * Tahap: margin 1 -> margin 0 -> zona longgar 27 -> tumpuk di atas bangunan.
 * @returns {{ok:true, blok:Array, situs:object, direlokasi:boolean, tumpuk:boolean}
 *          |{ok:false, menunggu:true}}
 */
export function rencanakanLokasi(blok, ctx) {
  const U = ctx.unit || 1;
  const fp = footprintDari(blok);
  const anchor = ctx.anchor || { x: fp.cx, z: fp.cz };
  const dasar = { fp, anchor, peta: ctx.peta, posPlayer: ctx.posPlayer, posMakhluk: ctx.posMakhluk || [], batasDunia: ctx.batasDunia, tanahDi: ctx.tanahDi };
  const maks = BOT_BUILD_CINCIN_MAKS * U, maks2 = 27 * U;
  const tahap = [
    { margin: 1, maks }, { margin: 0, maks }, { margin: 0, maks: maks2 },
    { margin: 0, maks: maks2, tumpuk: true },
  ];
  for (const t of tahap) {
    const r = cariTempatKosong({ ...dasar, ...t });
    if (!r) continue;
    const ddx = r.ccx - fp.cx, ddz = r.ccz - fp.cz;
    let ddy = 0;
    if (t.tumpuk) ddy = Math.round(r.top + 0.5) - fp.yMin;
    else if ((ddx || ddz) && ctx.tanahDi) {
      const lama = ctx.tanahDi(fp.cx, fp.cz);
      const tinggiRel = lama != null ? fp.yMin - lama : 0.5;
      ddy = Math.round(r.tanah + tinggiRel) - fp.yMin;
    }
    const final = blok.map((b) => ({ ...b, x: b.x + ddx, y: Math.min(400, b.y + ddy), z: b.z + ddz }));
    // PERMINTAAN PEMILIK (2026-12-18): "jangan build di avatar player dan jangan
    // build di tubuh bot lain". Cek per blok FINAL (bukan hanya pusat footprint -
    // template lebar seperti Gapura 5 blok bisa menimpa tubuh di sisi pinggir).
    const makhluk = ctx.posMakhluk || [];
    let menimpa = false;
    for (const f of final) {
      for (const m of makhluk) {
        if (Math.abs(f.x - m.x) <= 1.0 && Math.abs(f.z - m.z) <= 1.0) { menimpa = true; break; }
      }
      if (menimpa) break;
    }
    if (menimpa) continue;    // coba kandidat/tahap berikutnya
    return {
      ok: true,
      blok: final,
      situs: {
        cx: r.ccx, cz: r.ccz, rx0: fp.rx0, rx1: fp.rx1, rz0: fp.rz0, rz1: fp.rz1,
        minX: r.ccx + fp.rx0 - 0.5, maxX: r.ccx + fp.rx1 + 0.5,
        minZ: r.ccz + fp.rz0 - 0.5, maxZ: r.ccz + fp.rz1 + 0.5,
      },
      direlokasi: !!(ddx || ddz || ddy), tumpuk: !!t.tumpuk,
    };
  }
  return { ok: false, menunggu: true };
}

/** Titik berdiri bot: sisi situs yang menjauhi player, dalam zona aman 6..24. */
export function titikBerdiriBot(s, posPlayer, peta, U = 1, jangkau = 2) {
  const R = Math.hypot(Math.max(-s.rx0, s.rx1), Math.max(-s.rz0, s.rz1)) + jangkau;
  const dasar = posPlayer ? Math.atan2(s.cx - posPlayer.x, s.cz - posPlayer.z) : 0;
  let cadangan = null;
  for (const d of [0, 0.785, -0.785, 1.571, -1.571, 2.356, -2.356, 3.1416]) {
    const x = s.cx + Math.sin(dasar + d) * R, z = s.cz + Math.cos(dasar + d) * R;
    if (peta && peta.has(Math.round(x) + ',' + Math.round(z))) continue;
    if (!posPlayer) return { x, z };
    const j = Math.hypot(x - posPlayer.x, z - posPlayer.z);
    if (j >= BOT_AMAN_MIN * U && j <= BOT_AMAN_MAKS * U) return { x, z };
    if (!cadangan) cadangan = { x, z };
  }
  return cadangan || { x: s.cx + Math.sin(dasar) * R, z: s.cz + Math.cos(dasar) * R };
}

// ══ FASE MENUJU TITIK BERDIRI (permintaan pemilik 2026-12-18) ══
// Bot BERJALAN dulu ke titik berdiri sebelum memasang blok - bukan membangun
// dari jarak jauh. Snap dipakai bila mustahil berjalan kaki (terlalu jauh)
// atau MACET (tidak mendekat selama BOT_MACET_DTK).
export const BOT_JANGKAU_BERDIRI = 1.2;   // jarak dianggap "sampai" (unit)
export const BOT_SNAP_JARAK = 40;          // > ini langsung dipindah
export const BOT_MACET_DTK = 6;            // tidak mendekat selama ini -> snap

/**
 * Satu langkah menuju titik.
 * @returns {{sampai:boolean, arah:{x,z}, jarak:number, snap:boolean, alasan?:string}}
 */
export function langkahMenujuTitik(pos, titik, opsi = {}) {
  const dx = titik.x - pos.x, dz = titik.z - pos.z;
  const jarak = Math.hypot(dx, dz);
  const jangkau = opsi.jangkau || BOT_JANGKAU_BERDIRI;
  const panjangMacet = opsi.lamaMacet || 0;
  // "sampai" bila dalam jangkauan ATAU sudah MELEWATI titik: dengan langkah
  // besar (sprint) bot bisa melompati jangkauan tanpa pernah terdeteksi
  // (terukur: bot terus menjauh melewati titik 13.59).
  const lewat = opsi.jarakSebelum != null && jarak > opsi.jarakSebelum + 0.05;
  if (jarak <= jangkau || lewat) return { sampai: true, arah: { x: 0, z: 0 }, jarak, snap: false };
  const arah = { x: dx / jarak, z: dz / jarak };
  if (jarak > (opsi.snapJarak || BOT_SNAP_JARAK)) return { sampai: false, arah, jarak, snap: true, alasan: 'terlalu jauh' };
  if (panjangMacet >= (opsi.macetDtk || BOT_MACET_DTK)) return { sampai: false, arah, jarak, snap: true, alasan: 'macet' };
  return { sampai: false, arah, jarak, snap: false };
}
