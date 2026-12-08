/**
 * selectAllWorld.js — SELECT ALL khusus Property Tool
 * ============================================================================
 * PERMINTAAN USER: tombol "Select All" di panel Property (tepat di bawah
 * checkbox Select Box). Saat diklik, SEMUA objek di dunia aktif terpilih,
 * "semuanya tanpa terkecuali" — batas tunggal: "di dunia itu".
 *
 * KENAPA BUKAN MARQUEE: Select Box biasa menyaring kandidat:
 *   • tool scale  → blok NSI non-SI dibuang ("hitbox hilang")
 *   • selectBlock → guard area tim lain (toast warning, tidak dipilih)
 *   • _isScaleGhost → ghost scale ditolak
 *   • hanya blok yang layar-proyeksinya masuk kotak
 * Select All TIDAK memakai penyaring itu (user: tanpa terkecuali) — tetapi
 * tetap memakai definisi "dunia aktif" milik produk: entri
 * `threeRef.current.blocks` dengan `userData.isBlock === true`.
 *
 * Ghost clone/mirror yang BELUM final (`userData.cloneGhost === true`)
 * dikecualikan karena itu bukan objek dunia — ia operasi yang belum
 * di-commit. `clearSelection()` milik tool property MEMFINALKAN ghost
 * (menghapus penanda), jadi setelah final ghost itu MASUK dan ikut terpilih.
 * ============================================================================
 */

/**
 * Satu objek dianggap bagian dari dunia aktif bila:
 *  - objek nyata,
 *  - punya `userData.isBlock === true` (definisi blok milik produk),
 *  - BUKAN ghost clone/mirror yang belum difinalkan.
 * @param {any} b
 * @returns {boolean}
 */
export function isWorldBlock(b) {
  return !!(b && b.userData && b.userData.isBlock === true
    && b.userData.cloneGhost !== true);
}

/**
 * Kumpulkan SEMUA blok dunia aktif, tanpa penyaring Select Box.
 * Dedupe memakai identitas objek: `threeRef.blocks` bisa memuat entri yang
 * sama dua kali (jalur repair/restore), dan satu objek tidak boleh terhitung
 * dua kali.
 * @param {Array<any>|null|undefined} blocks
 * @returns {Array<any>}
 */
export function collectWorldBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!isWorldBlock(b)) continue;
    if (seen.has(b)) continue;
    seen.add(b);
    out.push(b);
  }
  return out;
}

/**
 * Status tri-state untuk pengaturan blok: 'on' | 'off' | 'mixed'.
 * Digunakan panel Property saat lebih dari satu blok terpilih dan nilainya
 * campur (satu ON, satu OFF) → tampilkan tanda tanya `?`.
 * @param {Array<any>} values boolean per blok (default ON = true bila undefined)
 * @returns {'on'|'off'|'mixed'}
 */
export function triState(values) {
  if (values.length === 0) return 'off';
  const allOn = values.every((v) => v !== false);
  const allOff = values.every((v) => v === false);
  if (allOn) return 'on';
  if (allOff) return 'off';
  return 'mixed';
}

/**
 * Baca boolean dari userData blok dengan default ON (!== false).
 * @param {any} b
 * @param {string} field 'anchored' | 'noCollision' | 'noShadow' | dst.
 * @returns {boolean}
 */
export function readBool(b, field) {
  return !!(b && b.userData && b.userData[field] !== false);
}

/**
 * Terapkan satu nilai boolean ke semua blok target.
 * @param {Array<any>} targets
 * @param {string} field
 * @param {boolean} value
 */
export function setBoolForAll(targets, field, value) {
  for (const b of targets) {
    if (!b || !b.userData) continue;
    b.userData[field] = value;
  }
}

/**
 * Terapkan Select All ke state seleksi nyata.
 * Murni terhadap I/O: tidak menyentuh scene, DOM, atau React — supaya jalur
 * produk ini bisa diuji tanpa browser (lihat test_selectAll_world.mjs).
 *
 * @param {Object} p
 * @param {Array<any>} p.blocks           daftar dunia aktif (threeRef.blocks)
 * @param {Set<any>} p.selectedBlocks     state seleksi aktual
 * @param {(b:any)=>void} [p.highlight]   dipanggil per blok (outline+emissive)
 * @returns {{targets:Array<any>, last:any|null, count:number}}
 */
export function applySelectAll({ blocks, selectedBlocks, highlight } = {}) {
  const targets = collectWorldBlocks(blocks);
  if (!selectedBlocks) return { targets, last: null, count: 0 };
  let last = null;
  for (let i = 0; i < targets.length; i++) {
    const b = targets[i];
    selectedBlocks.add(b);
    if (highlight) highlight(b);
    last = b;
  }
  return { targets, last, count: selectedBlocks.size };
}
