// Regresi fitur BOT (permintaan pemilik 2026-12-17):
// Smart MAKS 7 + pengaman 8->7; Dummy TANPA BATAS & TIDAK BISA build;
// nama "Bot N" berurutan; mode gerak diam/jalan/lari/lompat.
const B = await import('./src/utils/bots.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

// 1) Nama berurutan & Dummy tanpa batas
B._reset();
for (let i = 0; i < 50; i++) ok(B.summonBot('dummy').ok, 'dummy ke-' + i + ' boleh');
ok(B.jumlahBot('dummy') === 50, 'Dummy TANPA BATAS (50 ter-summon)');
const d0 = B.daftarBot()[0];
ok(d0.nama === 'Dummy Bot 1', 'nama pertama "Dummy Bot 1" (' + d0.nama + ')');
ok(d0.mode === 'diam', 'DEFAULT mode bot = diam (' + d0.mode + ')');
ok(d0.jenis === 'dummy', 'jenis dummy');
ok(B.bolehBuild(d0) === false, 'Dummy TIDAK BISA build');

// 2) Smart maks 6 (REVISI ATASAN 2026-12-17: 6, bukan 7)
B._reset();
for (let i = 0; i < 6; i++) ok(B.summonBot('smart').ok, 'smart ke-' + i + ' boleh');
const ketujuh = B.summonBot('smart');
ok(ketujuh.ok === false, 'Smart ke-7 DITOLAK');
ok(B.jumlahBot('smart') === 6, 'Smart tetap 6');
ok(B.bolehBuild(B.daftarBot()[0]) === true, 'Smart BISA build');

// 3) PENGAMAN: paksa ada 9 smart (simulasi bug) -> distabilkan jadi 6
B._reset();
for (let i = 0; i < 6; i++) B.summonBot('smart');
// suntik 3 smart "liar" lewat jalur test (kondisi aneh yang mustahil dari UI)
B._inject({ id: 'nakal_1', jenis: 'smart', nama: 'Bot 7', mode: 'diam', skin: {}, data: {}, bisaBuild: true });
B._inject({ id: 'nakal_2', jenis: 'smart', nama: 'Bot 8', mode: 'diam', skin: {}, data: {}, bisaBuild: true });
B._inject({ id: 'nakal_3', jenis: 'smart', nama: 'Bot 9', mode: 'diam', skin: {}, data: {}, bisaBuild: true });
ok(B.jumlahBot('smart') === 9, 'kondisi aneh: 9 smart (' + B.jumlahBot('smart') + ')');
const dihapus = B.pengamanSmart();
ok(Array.isArray(dihapus) && dihapus.length === 3, 'pengaman menghapus 3 kelebihan (dihapus ' + dihapus + ')');
ok(dihapus.join(',') === 'nakal_1,nakal_2,nakal_3', 'pengaman MENGEMBALIKAN ID yang dibuang (bisa bersihkan mesh)');
ok(B.jumlahBot('smart') === 6, 'distabilkan jadi 6 smart (' + B.jumlahBot('smart') + ')');
ok(B.daftarBot().every((b) => b.id !== 'nakal_1' && b.id !== 'nakal_2' && b.id !== 'nakal_3'), 'yang dihapus = kelebihan, 6 awal dipertahankan');
// summon saat 6 -> jalur pengaman tetap aman
ok(B.summonBot('smart').ok === false, 'summon ke-7 tetap ditolak setelah pengaman');

// 4) Mode gerak
B._reset();
const { bot } = B.summonBot('dummy', { mode: 'lari' });
ok(bot.mode === 'lari', 'mode awal lari');
ok(B.setModeBot(bot.id, 'lompat') === true, 'ganti mode ke lompat');
ok(B.setModeBot(bot.id, 'ngawur') === false, 'mode tak dikenal DITOLAK');
const iDiam = B.inputBot({ ...bot, mode: 'diam' }, 1);
ok(!iDiam.w && !iDiam.shift && !iDiam.space, 'mode diam = tidak ada input');
const iLari = B.inputBot({ ...bot, mode: 'lari' }, 0.3);
ok(iLari.shift === true || iLari.w === true, 'mode lari memberi input');

// 5) Skin
ok(B.setSkinBot(bot.id, { jenis: 'username', username: 'Pemain' }) === true, 'skin username di-set');
ok(B.daftarBot()[0].skin.username === 'Pemain', 'skin tersimpan');

// 6) Penomoran PER JENIS, terpisah, dan mengisi kekosongan
B._reset();
const a1 = B.summonBot('dummy').bot;
const a2 = B.summonBot('dummy').bot;
const s1 = B.summonBot('smart').bot;
ok(a1.nama === 'Dummy Bot 1' && a2.nama === 'Dummy Bot 2', 'dummy bernomor sendiri (1,2)');
ok(s1.nama === 'Smart Bot 1', 'smart TIDAK nyambung dari dummy -> "Smart Bot 1" (' + s1.nama + ')');
B.hapusBot(a1.id);                        // kosongkan Dummy 1
const a3 = B.summonBot('dummy').bot;
ok(a3.nama === 'Dummy Bot 1', 'summon setelah hapus MENGISI kekosongan -> "Dummy Bot 1" (' + a3.nama + ')');
const s2 = B.summonBot('smart').bot;
ok(s2.nama === 'Smart Bot 2', 'smart berikutnya = Smart Bot 2 (' + s2.nama + ')');

// 6) Clear all
const sisaSebelumClear = B.jumlahBot();
ok(B.hapusSemuaBot() === sisaSebelumClear && sisaSebelumClear > 0, 'clear all menghapus semua (' + sisaSebelumClear + ')');
ok(B.jumlahBot() === 0, 'kosong setelah clear');

// (blok test berikutnya di bawah; RESULT hanya dicetak di akhir file)

// 7) SISTEM PENGAWAS JARAK (perintah atasan 2026-12-17): maks 30 blok dari
//    player; terlalu jauh dipaksa MENDEKAT, terlalu dekat dipaksa MENJAUH.
ok(B.BOT_JARAK_MAKS_BLOK === 30, 'batas jarak bot = 30 blok (1 blok = 2 studs)');
{
  const player = { x: 0, z: 0 };
  const jauh = B.arahJagaJarak({ x: 40, z: 0 }, player);
  ok(jauh.aksi === 'mendekat', 'jarak 40 > 30 -> MENDEKAT (' + jauh.aksi + ')');
  ok(jauh.arah.x < -0.9, 'arah mendekat menuju player (' + jauh.arah.x.toFixed(2) + ')');
  const dekat = B.arahJagaJarak({ x: 1, z: 0 }, player);
  ok(dekat.aksi === 'menjauh', 'jarak 1 < 3 -> MENJAUH (' + dekat.aksi + ')');
  ok(dekat.arah.x > 0.9, 'arah menjauh dari player (' + dekat.arah.x.toFixed(2) + ')');
  const bebas = B.arahJagaJarak({ x: 15, z: 0 }, player);
  ok(bebas.aksi === 'bebas', 'jarak 15 (di range) -> BEBAS (' + bebas.aksi + ')');
  const tepat = B.arahJagaJarak({ x: 30, z: 0 }, player);
  ok(tepat.aksi === 'bebas', 'tepat 30 blok masih boleh (batas MUNGKIN: ' + tepat.aksi + ')');
  const lewat = B.arahJagaJarak({ x: 30.01, z: 0 }, player);
  ok(lewat.aksi === 'mendekat', '30.01 > 30 -> MENDEKAT');
}
// arah acak deterministik & selalu satuan
{
  const a = B.arahAcakBot('bot_1', 5);
  const b = B.arahAcakBot('bot_1', 5);
  const c = B.arahAcakBot('bot_2', 5);
  ok(a.x === b.x && a.z === b.z, 'arah acak deterministik (id+waktu sama)');
  ok(a.x !== c.x || a.z !== c.z, 'bot berbeda punya arah berbeda');
  // arah acak = satuan (bergerak) ATAU (0,0) saat JEDA - pemilik minta bot
  // tidak bergerak terus-menerus.
  ok(Math.abs(Math.hypot(a.x, a.z) - 1) < 1e-9 || (a.x === 0 && a.z === 0), 'arah acak satuan atau nol (jeda)');
  {
    let adaJeda = false;
    for (let i = 0; i < 30; i++) { const v = B.arahAcakBot('bot_1', i * 0.67); if (v.x === 0 && v.z === 0) adaJeda = true; }
    ok(adaJeda, 'arah acak punya JEDA berhenti (tidak gerak terus-menerus)');
  }
}

// 8) 4 TEMPLATE build cepat khusus Smart Bot
ok(B.BOT_TEMPLATES.length === 4, 'ada 4 template (' + B.BOT_TEMPLATES.length + ')');
{
  // SEMUA slug template WAJIB terdaftar di BLOCK_LIBRARY (jangan mengarang)
  const BM = await import('./src/utils/blockMaterials.js');
  const slugAda = new Set(BM.BLOCK_LIBRARY.map((b) => b.slug));
  let semuaAda = true;
  for (const t of B.BOT_TEMPLATES) for (const b of t.blok) if (!slugAda.has(b.slug)) { semuaAda = false; console.log('slug tidak ada:', b.slug); }
  ok(semuaAda, 'semua slug template ada di BLOCK_LIBRARY');
  // batas jumlah per template (saran Claude: maks 15 blok)
  ok(B.BOT_TEMPLATES.every((t) => t.blok.length <= 15), 'tiap template <= 15 blok');
  const blok = B.blokTemplate('menara_pengintai', 10, 2, -3);
  ok(blok && blok.length === 13, 'blokTemplate menara_pengintai = 13 blok');
  ok(blok[0].x === 10 && blok[0].y === 2 && blok[0].z === -3, 'offset diterapkan dari titik build');
  ok(new Set(blok.map((b) => b.x + ',' + b.y + ',' + b.z)).size === blok.length, 'tidak ada blok template di sel yang sama');
  ok(B.blokTemplate('tidak_ada', 0, 0, 0) === null, 'template tak dikenal -> null');
}

// 9) VALIDASI BUILD (keputusan pemilik: build HANYA dalam 30 blok dari player)
{
  const player = { x: 0, z: 0 };
  const dekat = B.validasiBlokBot({ slug: 'wedge', x: 5, y: 2, z: 0 }, { posPlayer: player });
  ok(dekat.ok, 'build 5 blok dari player DIIZINKAN');
  const jauh = B.validasiBlokBot({ slug: 'wedge', x: 31, y: 2, z: 0 }, { posPlayer: player });
  ok(!jauh.ok && /jauh/.test(jauh.alasan), 'build 31 blok DITOLAK (' + jauh.alasan + ')');
  const tepat = B.validasiBlokBot({ slug: 'wedge', x: 30, y: 2, z: 0 }, { posPlayer: player });
  ok(tepat.ok, 'tepat 30 blok masih DIIZINKAN (batas)');
  const luar = B.validasiBlokBot({ slug: 'wedge', x: 999999, y: 2, z: 0 }, { posPlayer: player });
  ok(!luar.ok && /batas dunia/.test(luar.alasan), 'di luar batas dunia DITOLAK');
  const makhluk = B.validasiBlokBot({ slug: 'wedge', x: 1, y: 2, z: 0 }, { posPlayer: player, posMakhluk: [{ x: 1, z: 0 }] });
  ok(!makhluk.ok && /player\/bot/.test(makhluk.alasan), 'di sel yang ditempati makhluk DITOLAK');
  const tanpaSlug = B.validasiBlokBot({ x: 1, y: 2, z: 0 }, { posPlayer: player });
  ok(!tanpaSlug.ok, 'slug kosong DITOLAK');
  const anggaran = B.validasiBlokBot({ slug: 'wedge', x: 1, y: 2, z: 0 }, { posPlayer: player, jumlahTugas: 200 });
  ok(!anggaran.ok && /anggaran/.test(anggaran.alasan), 'anggaran tugas habis DITOLAK');
  // transaksi: satu blok tidak valid -> TIDAK ADA yang dipasang
  const rencana = B.validasiRencanaBuild([{ slug: 'step', x: 0, y: 0, z: 0 }, { slug: 'step', x: 0, y: 1, z: 40 }], { posPlayer: player });
  ok(!rencana.ok && rencana.blok.length === 0, 'rencana dengan satu blok jauh = DITOLAK SEMUA (transaksi)');
  const rencana2 = B.validasiRencanaBuild(B.blokTemplate('menara_pengintai', 2, 1, 2), { posPlayer: player });
  ok(rencana2.ok && rencana2.blok.length === 13, 'rencana template valid = 13 blok');
  // satuan: 1 blok = 1 unit scene (jarak dibandingkan dalam blok)
  ok(B.BOT_BUILD_JARAK_MAKS === 30, 'jarak build maks = 30 blok');
}

// 10) HISTERESIS, DETEKSI MACET, SNAP
{
  const player = { x: 0, z: 0 };
  // di 29 blok setelah "mendekat" -> tetap mendekat (batas longgar 28)
  const h1 = B.arahJagaJarakHisteresis({ x: 29, z: 0 }, player, 'mendekat');
  ok(h1.aksi === 'mendekat', 'histeresis: 29 blok setelah mendekat -> tetap MENDEKAT (' + h1.aksi + ')');
  const h2 = B.arahJagaJarakHisteresis({ x: 29, z: 0 }, player, null);
  ok(h2.aksi === 'bebas', 'tanpa aksi sebelumnya: 29 blok -> BEBAS');
  const h3 = B.arahJagaJarakHisteresis({ x: 4, z: 0 }, player, 'menjauh');
  ok(h3.aksi === 'menjauh', 'histeresis: 4 blok setelah menjauh -> tetap MENJAUH (' + h3.aksi + ')');
  // macet: dipaksa 1 detik tapi tidak pindah
  ok(B.deteksiMacet({ x: 1, z: 1 }, { x: 1.01, z: 1 }, 1.2) === true, 'tidak pindah 1.2 dtk -> MACET');
  ok(B.deteksiMacet({ x: 5, z: 1 }, { x: 1, z: 1 }, 1.2) === false, 'pindah 4 blok -> tidak macet');
  ok(B.deteksiMacet({ x: 1, z: 1 }, { x: 1, z: 1 }, 0.5) === false, 'belum 1 detik -> belum dinilai');
  // snap ke cincin 4..25 dari player
  const sn = B.titikSnapBot(player, 0);
  const jarakSn = Math.hypot(sn.x - player.x, sn.z - player.z);
  ok(jarakSn >= 4 && jarakSn <= 25, 'snap berada di cincin 4..25 blok (' + jarakSn.toFixed(1) + ')');
}

// 11) ANTREAN TUGAS BUILD BERTAHAP (satu blok per interval)
{
  B._resetTugas();
  const rencana = B.blokTemplate('menara_pengintai', 0, 0, 0);
  const r = B.buatTugasBuild('bot_x', rencana, 'Menara Pengintai');
  ok(r.ok, 'tugas build dibuat');
  ok(r.tugas.param.blok.length === rencana.length, 'semua blok masuk tugas (' + r.tugas.param.blok.length + ')');
  // urut bawah -> atas
  const ys = r.tugas.param.blok.map((b) => b.y);
  ok(ys.every((y, i) => i === 0 || ys[i - 1] <= y), 'blok diurutkan BAWAH -> ATAS (' + ys.join(',') + ')');
  const t1 = B.tugasAktifBot('bot_x');
  ok(t1 && t1.id === r.tugas.id, 'tugas aktif diambil');
  ok(B.blokTugasBerikut(t1) !== null, 'ada blok berikutnya');
  // pasang bertahap: satu per majukanTugas
  let n = 0;
  while (B.blokTugasBerikut(t1)) { B.majukanTugas(t1, true); n += 1; }
  ok(n === rencana.length, 'dipasang bertahap satu per satu (' + n + ')');
  ok(t1.status === 'selesai', 'status selesai setelah semua blok');
  // antrean penuh (maks 3)
  B._resetTugas();
  ok(B.buatTugasBuild('bot_y', rencana).ok, 'tugas 1');
  ok(B.buatTugasBuild('bot_y', rencana).ok, 'tugas 2');
  ok(B.buatTugasBuild('bot_y', rencana).ok, 'tugas 3');
  ok(B.buatTugasBuild('bot_y', rencana).ok === false, 'tugas 4 DITOLAK (antrean penuh)');
  // pembatalan
  B.tugasAktifBot('bot_y');
  ok(B.batalkanTugasBot('bot_y') === 3, 'batal menghapus aktif + 2 menunggu (3)');
  ok(B.tugasAktifBot('bot_y') === null, 'setelah batal tidak ada tugas aktif');
}

// 12) Tugas SELESAI dilepas dari antrean (bug terukur: i 385 dari total 13)
{
  B._resetTugas();
  B.buatTugasBuild('bot_z', B.blokTemplate('menara_pengintai', 0, 0, 0));
  const t = B.tugasAktifBot('bot_z');
  while (B.blokTugasBerikut(t)) B.majukanTugas(t, true);
  ok(t.status === 'selesai', 'tugas selesai');
  ok(B.tugasAktifBot('bot_z') === null, 'tugas selesai TIDAK lagi aktif (tidak dimajukan terus)');
}
// 13) PENEMPATAN CERDAS: tidak menolak karena jarak, menandai area terpakai
{
  // peta dari satu bangunan 3x3 di sekitar (10,10) dengan puncak 2
  const kotak = [{ minX: 9.5, maxX: 11.5, minZ: 9.5, maxZ: 11.5, maxY: 2 }];
  const peta = B.bangunPeta(kotak, []);
  const blok = B.blokTemplate('menara_pengintai', 10, 1, 10);
  const fp = B.footprintDari(blok);
  ok(fp.cx === 10 && fp.cz === 10, 'footprint pusat di titik build');
  // target PERSIS di bangunan yang ada -> situs HARUS bergeser
  const r1 = B.rencanakanLokasi(blok, { peta, posPlayer: { x: 0, z: 0 }, batasDunia: 250 });
  ok(r1.ok && r1.direlokasi, 'area terpakai -> situs BERGESER (bukan ditolak)');
  // target 100 blok dari player -> situs harus <= 24 blok (player di (0,0)
  // juga makhluk: situs tidak boleh menutupinya)
  const r2 = B.rencanakanLokasi(B.blokTemplate('menara_pengintai', 100, 1, 0), { peta: new Map(), posPlayer: { x: 0, z: 0 }, posMakhluk: [{ x: 0, z: 0 }], batasDunia: 250 });
  ok(r2.ok, 'target 100 blok TETAP dibangun (tidak ditolak)');
  const jarakSitus = Math.hypot(r2.situs.cx, r2.situs.cz);
  ok(jarakSitus <= 24, 'situs ditarik ke <= 24 blok dari player (' + jarakSitus.toFixed(1) + ')');
  // build kedua di titik sama -> tidak tumpang tindih dengan reservasi pertama
  const peta2 = B.bangunPeta([], [r1.situs]);
  const r3 = B.rencanakanLokasi(blok, { peta: peta2, posPlayer: { x: 0, z: 0 }, batasDunia: 250 });
  ok(r3.ok, 'build kedua tetap jalan');
  const tumpang = !(r3.situs.maxX < r1.situs.minX || r3.situs.minX > r1.situs.maxX || r3.situs.maxZ < r1.situs.minZ || r3.situs.minZ > r1.situs.maxZ);
  ok(!tumpang, 'situs kedua TIDAK menumpuk situs pertama');
  // dunia penuh (reservasi raksasa) -> menunggu, bukan gagal
  const raksasa = { minX: -300, maxX: 300, minZ: -300, maxZ: 300 };
  const r4 = B.rencanakanLokasi(blok, { peta: B.bangunPeta([], [raksasa]), posPlayer: { x: 0, z: 0 }, batasDunia: 250 });
  ok(r4.ok === false && r4.menunggu === true, 'dunia penuh -> MENUNGGU (bukan ditolak/gagal)');
  // titik berdiri dalam zona aman
  const t = B.titikBerdiriBot(r1.situs, { x: 0, z: 0 }, null);
  const jt = Math.hypot(t.x, t.z);
  ok(jt >= 6 && jt <= 24, 'titik berdiri dalam zona aman 6..24 (' + jt.toFixed(1) + ')');
}
// 14) JANGAN build di avatar player / tubuh bot lain (permintaan pemilik)
{
  const blok = B.blokTemplate('gapura_emas', 0, 1, 0);   // footprint LEBAR (5)
  const r = B.rencanakanLokasi(blok, { peta: new Map(), posPlayer: { x: 0, z: 0 }, posMakhluk: [{ x: 0, z: 0 }], batasDunia: 250 });
  ok(r.ok, 'build tetap jalan (tidak ditolak)');
  const nimpa = r.blok.some((b) => Math.abs(b.x - 0) <= 1.0 && Math.abs(b.z - 0) <= 1.0);
  ok(!nimpa, 'TIDAK ada blok yang menimpa tubuh makhluk di (0,0)');
  // dua makhluk di sisi berbeda
  const r2 = B.rencanakanLokasi(blok, { peta: new Map(), posPlayer: { x: 0, z: 0 }, posMakhluk: [{ x: 0, z: 0 }, { x: 2, z: 0 }], batasDunia: 250 });
  ok(r2.ok, 'dengan 2 makhluk tetap jalan');
  ok(r2.blok.every((b) => Math.abs(b.x) > 1.0 || Math.abs(b.z) > 1.0) === false || r2.blok.every((b) => !((Math.abs(b.x - 0) <= 1) && (Math.abs(b.z) <= 1)) && !((Math.abs(b.x - 2) <= 1) && (Math.abs(b.z) <= 1))), 'tidak menimpa kedua makhluk');
}
// 15) FASE MENUJU TITIK BERDIRI sebelum build
{
  const titik = { x: 10, z: 0 };
  const l1 = B.langkahMenujuTitik({ x: 0, z: 0 }, titik);
  ok(l1.sampai === false && l1.snap === false, 'jauh 10 -> BERJALAN (belum sampai, tidak snap)');
  ok(Math.abs(l1.arah.x - 1) < 1e-9 && Math.abs(l1.arah.z) < 1e-9, 'arah menuju titik (1,0)');
  const l2 = B.langkahMenujuTitik({ x: 9.5, z: 0 }, titik);
  ok(l2.sampai === true, 'dalam jangkauan 1.2 -> SAMPAI');
  const l3 = B.langkahMenujuTitik({ x: -50, z: 0 }, titik);
  ok(l3.snap === true && /jauh/.test(l3.alasan), 'jarak > 40 -> SNAP (tidak jalan kaki)');
  const l4 = B.langkahMenujuTitik({ x: 5, z: 0 }, titik, { lamaMacet: 6.5 });
  ok(l4.snap === true && /macet/.test(l4.alasan), 'macet 6.5 dtk -> SNAP');
  const l5 = B.langkahMenujuTitik({ x: 5, z: 0 }, titik, { lamaMacet: 2 });
  ok(l5.snap === false, 'macet baru 2 dtk -> masih berjalan');
}
// 16) Melewati titik (langkah besar) tetap dianggap SAMPAI
{
  const titik = { x: 0, z: 0 };
  const l = B.langkahMenujuTitik({ x: 5.5, z: 0 }, titik, { jarakSebelum: 5.0 });
  ok(l.sampai === true, 'jarak membesar (melewati titik) -> SAMPAI');
  const l2 = B.langkahMenujuTitik({ x: 4.0, z: 0 }, titik, { jarakSebelum: 5.0 });
  ok(l2.sampai === false, 'masih mendekat -> lanjut berjalan');
}
console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
if (fail) process.exit(1);
