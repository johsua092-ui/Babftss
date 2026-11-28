/**
 * nsiL3Order.js — URUTAN TAMPIL NSI LEVEL 3 (BAB 248.4 / 248.5).
 *
 * SUMBER TUNGGAL: "C:\Users\user\Babft Project\Database anggota NSI level 3.md"
 * (78 anggota, #1 Locked Door). Pemilik bekerja ACAK, TAPI urutan tampil di
 * panel Place WAJIB selalu ikut nomor database — bukan urutan pengerjaan,
 * bukan urutan registrasi, bukan urutan commit.
 *
 * ATURAN KERAS (bab 248.3/248.5):
 *  - DILARANG mengubah urutan daftar ini (pelanggaran berat).
 *  - NSI L3 baru di-INSERT sesuai nomor urutnya (item lain terdorong,
 *    urutan relatif item lama tidak berubah).
 *  - Item selesai (ACC + push) tetap di daftar (nomor tidak boleh dihapus),
 *    database-nya yang dicoret "(SUDAH DIKERJAKAN)".
 *  - Registrasi NSI L3 baru WAJIB menyertakan nsiL3No(nama).
 */

export const NSI_L3_ORDER = [
  'Locked Door',                 // 1  (SUDAH DIKERJAKAN)
  'TNT',                         // 2
  'Dynamite',                    // 3
  'Spike Trap',                  // 4
  'Soccer Ball',                 // 5
  'Sensor Block',                // 6  (berubah jadi SI — hanya bila ditunjuk pemilik)
  'Cannon',                      // 7
  'Big Cannon',                  // 8
  'Egg Cannon',                  // 9
  'Snowball Launcher',           // 10
  'Minigun',                     // 11
  'Harpoon',                     // 12
  'Dual Candy Cane Harpoon',     // 13
  'Gold Harpoon',                // 14
  'Dragon Harpoon',              // 15
  'Thruster',                    // 16
  'Ultra Thruster',              // 17
  'Jet Turbine',                 // 18
  'Sonic Jet Turbine',           // 19
  'Ultra Boat Motor',            // 20
  'Boat Motor',                  // 21
  'Glue',                        // 22
  'Balloon Block',               // 23 (berubah jadi SI — hanya bila ditunjuk pemilik)
  'Mounted Cannon',              // 24
  'Mounted Flintlocks',          // 25
  'Mounted Swords',              // 26
  'Potions',                     // 27
  'Mounted Bow',                 // 28
  'Mounted Knight Sword',        // 29
  'Mounted Wizard Staff',        // 30
  'Mounted Candy Cane Sword',    // 31
  'Classic Firework',            // 32
  'Firework 4',                  // 33
  'Firework 3',                  // 34
  'Firework 2',                  // 35
  'Firework 1',                  // 36
  'Button',                      // 37
  'Dome Camera',                 // 38
  'Camera',                      // 39
  'Switch',                      // 40
  'Light Bulb',                  // 41
  'Parachute Block',             // 42 (berubah jadi SI — hanya bila ditunjuk pemilik)
  'Big Switch',                  // 43
  'Lever',                       // 44
  'Delay',                       // 45
  'Music Note',                  // 46
  'Display Block',               // 47
  'Gate',                        // 48 (gerbang logika; nama identitas tetap "Gate")
  'Car Seat',                    // 49
  'Pilot Seat',                  // 50
  'Remote Controller',           // 51
  'Servo',                       // 52
  'Piston',                      // 53
  'Hinge',                       // 54
  'Suspension',                  // 55
  'Bar',                         // 56
  'Rope',                        // 57
  'Wheel',                       // 58
  'Front Wheel',                 // 59
  'Back Wheel',                  // 60
  'Huge Front Wheel',            // 61
  'Huge Back Wheel',             // 62
  'Cookie Front Wheel',          // 63
  'Cookie Back Wheel',           // 64
  'Peppermint Front Wheel',      // 65
  'Peppermint Back wheel',       // 66 (ejaan database dipertahankan)
  'Magnet',                      // 67
  'Blue Candy',                  // 68
  'Orange Candy',                // 69
  'Purple Candy',                // 70
  'Pink Candy',                  // 71
  'Red Candy',                   // 72
  'Jetpack',                     // 73
  'Easter Jetpack',              // 74
  'Shield Generator',            // 75 (satu-satunya NSI beranimasi naik-turun pelan)
  'Ultra Jetpack',               // 76
  'Portal',                      // 77
  'Mystery Box',                 // 78
];

// Nomor tak dikenal → di belakang semua item database (tetap deterministik).
export const NSI_L3_UNKNOWN = 9999;

const norm = (s) => String(s == null ? '' : s)
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/_/g, ' ')
  .replace(/[^a-z0-9 ]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const NUM = new Map(NSI_L3_ORDER.map((n, i) => [norm(n), i + 1]));

/**
 * Nomor urut database untuk satu NSI L3.
 * Menerima nama identitas ('Locked Door'), label, maupun slug ('locked_door').
 */
export function nsiL3No(nameOrSlug) {
  return NUM.get(norm(nameOrSlug)) ?? NSI_L3_UNKNOWN;
}

/** Pembanding siap pakai untuk Array.sort (nomor database, lalu nama). */
export function compareNsiL3(a, b) {
  const na = nsiL3No(a);
  const nb = nsiL3No(b);
  if (na !== nb) return na - nb;
  return String(a || '').localeCompare(String(b || ''));
}

/** Nomor urut untuk objek entri BLOCK_LIBRARY ({ name, label, slug }). */
export function nsiL3NoOfBlock(b) {
  if (!b) return NSI_L3_UNKNOWN;
  return nsiL3No(b.name) !== NSI_L3_UNKNOWN
    ? nsiL3No(b.name)
    : (nsiL3No(b.label) !== NSI_L3_UNKNOWN ? nsiL3No(b.label) : nsiL3No(b.slug));
}
