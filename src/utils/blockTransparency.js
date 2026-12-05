// BAB 317 (laporan pemilik 2026-12-05): "saya invisiblekan si sensor blocknya,
// lalu saya coba clone, hasilnya memang tergandakan tapi hasil yang telah
// tergandakan itu malah jadi invisiblenya 0% ... berlaku juga bagi mirror".
//
// AKAR: transparansi tersimpan di DUA tempat — DATA (`userData.transparencyPct`)
// dan TAMPILAN (opacity/transparent/depthWrite material; Sensor: + kaca). Hanya
// panel Property yang menulis keduanya. Setiap jalur yang membangun mesh BARU
// dari block lama (ghost otomatis, klik Clone, klik Mirror, seleksi kotak,
// undo/redo) menyalin properti block satu per satu dengan tangan — dan
// transparansi tidak pernah masuk daftar salinan itu. Sensor paling terlihat
// karena tampilannya diturunkan tiap frame dari data yang hilang.
//
// ATURAN: `userData.transparencyPct` = satu-sumber-kebenaran; tampilan SELALU
// ditulis bersama data lewat applyBlockTransparency. Jalur yang membangun mesh
// baru WAJIB memanggil carryBlockTransparency (penggandaan) atau
// applyBlockTransparency (restore dari snapshot).
import { setSensorTransparency } from './nsiSensor.js';

/** Nilai transparansi tersimpan (0..100) atau null bila belum pernah diatur. */
export function blockTransparencyPct(block) {
  const v = block && block.userData ? block.userData.transparencyPct : undefined;
  if (typeof v !== 'number' || !isFinite(v)) return null;
  return Math.max(0, Math.min(100, Math.round(v)));
}

/** Terapkan transparansi: menulis DATA + TAMPILAN sekaligus. Sensor mengikuti
 *  aturan bab 313 (hanya 0/100; nilai lain DITOLAK tanpa mengubah apa pun).
 *  Mengembalikan true bila diterapkan. */
export function applyBlockTransparency(block, pct) {
  if (!block || !block.userData) return false;
  const p = Math.max(0, Math.min(100, Math.round(Number(pct))));
  if (block.userData.isSensor) return setSensorTransparency(block, p);
  block.userData.transparencyPct = p;
  const opacity = 1 - (p / 100);
  const mats = Array.isArray(block.material) ? block.material : [block.material];
  mats.forEach((m) => {
    if (!m) return;
    if (p > 0) {
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = opacity > 0.5;   // hindari artefak saat sangat transparan
    } else {
      // 0% = kembali solid sepenuhnya (transparent dimatikan).
      m.transparent = false;
      m.opacity = 1;
      m.depthWrite = true;
    }
    m.needsUpdate = true;
  });
  return true;
}

/** Bawa transparansi block SUMBER ke HASIL duplikasinya (clone/mirror). Harus
 *  dipanggil SETELAH bagian NSI hasil dibangun (Sensor perlu `isSensor`) dan
 *  sebelum outline/scene memakai mesh hasil. No-op bila sumber belum pernah
 *  diatur transparansinya. */
export function carryBlockTransparency(src, dst) {
  if (!src || !dst || src === dst) return false;
  const pct = blockTransparencyPct(src);
  if (pct === null) return false;
  return applyBlockTransparency(dst, pct);
}
