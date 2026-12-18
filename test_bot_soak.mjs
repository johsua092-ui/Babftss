// SOAK TEST bot (review Claude): operasi acak berulang, lalu periksa
// INVARIAN: Smart Bot tidak pernah > batas, ID unik, nama unik per jenis,
// dan nomor mengisi kekosongan.
import * as B from './src/utils/bots.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

B._reset();
let benih = 12345;
const acak = () => { benih = (benih * 1103515245 + 12345) % 2147483648; return benih / 2147483648; };

for (let langkah = 0; langkah < 3000; langkah++) {
  const r = acak();
  const daftar = B.daftarBot();
  if (r < 0.45) B.summonBot(acak() < 0.5 ? 'dummy' : 'smart');
  else if (r < 0.75 && daftar.length) B.hapusBot(daftar[Math.floor(acak() * daftar.length)].id);
  else if (r < 0.85 && daftar.length) B.setModeBot(daftar[Math.floor(acak() * daftar.length)].id, B.BOT_MODES[Math.floor(acak() * 4)]);
  else if (r < 0.95) B.pengamanSmart();
  else B.hapusSemuaBot();

  // INVARIAN setiap langkah
  const d = B.daftarBot();
  ok(d.filter((b) => b.jenis === 'smart').length <= B.BOT_MAKS_SMART, 'langkah ' + langkah + ': Smart tidak pernah melebihi batas');
  ok(new Set(d.map((b) => b.id)).size === d.length, 'langkah ' + langkah + ': ID unik');
  ok(new Set(d.map((b) => b.nama)).size === d.length, 'langkah ' + langkah + ': nama unik');
}
// setelah operasi acak, tambahkan bot dan pastikan nomor mengisi kekosongan
B.hapusSemuaBot();
B.summonBot('dummy'); B.summonBot('dummy'); B.summonBot('smart'); B.summonBot('smart');
const d0 = B.daftarBot();
B.hapusBot(d0.find((b) => b.nama === 'Smart Bot 1').id);
const baru = B.summonBot('smart').bot;
ok(baru.nama === 'Smart Bot 1', 'nomor mengisi kekosongan setelah soak (' + baru.nama + ')');
console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
if (fail) process.exit(1);
