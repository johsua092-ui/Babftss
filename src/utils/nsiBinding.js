// ══════════════════════════════════════════════════════════════════════════
// nsiBinding.js — SISTEM BINDING NSI MECHANICAL (BAB 258, FASE 1)
// ══════════════════════════════════════════════════════════════════════════
// Aturan yang DITEGAKKAN (kontrak bab 258.1–258.3):
//  - Mechanical INPUT  = sumber sinyal (Switch, NSI L3 #40).
//  - Mechanical OUTPUT = penerima sinyal (Light Bulb, NSI L3 #41).
//  - Matriks: INPUT→INPUT ✗ · OUTPUT→OUTPUT ✗ · OUTPUT→INPUT ✗ · INPUT→OUTPUT ✓
//  - Equip Binding → border TIPIS 6 sisi berwarna (bukan hollow):
//      input  = ungu muda setengah tua, output = kuning muda setengah oranye.
//  - Kursor dekat → menebal; menjauh → tipis; klik kiri → PERMANEN.
//  - Unequip → semua border hilang; equip lagi → tipis lagi (state direset).
//  - Klik input lalu output → border hilang, kabel gelombang beranimasi
//    input→output muncul (warna ujung mengikuti warna border peran).
//  - Saklar ON → bohlam menyala; OFF → mati.
// Modul ini TIDAK menyentuh state React; app cukup memanggil enable/disable/
// click/hover/toggleSwitch/update.
// ══════════════════════════════════════════════════════════════════════════

import { makeBindingWire, updateWireEnds, WIRE_CELL } from './bindingWire.js';
import { getAuraMaterialFor } from './blockTint.js';
// bab 324: logika Gate = satu sumber kebenaran di modul Gate (bukan salinan).
import { evalGate as evalGateFn } from './nsiGate.js';
import { terimaSinyalDisplay } from './nsiDisplay.js';
import { mulaiHilangGlue } from './nsiGlue.js';

export const BIND_ROLE_INPUT = 'input';
export const BIND_ROLE_OUTPUT = 'output';
// PERAN GANDA (perintah pemilik 2026-11-29): Logic Gate & Delay punya DUA
// peran dalam satu tubuh — bisa jadi input DAN output tergantung konteks
// rangkaian. Aturan "ILEGAL" (INPUT→INPUT / OUTPUT→OUTPUT) TIDAK PERNAH
// berlaku untuk mereka; arah sambungan ditentukan oleh lawan pasangannya.
export const BIND_ROLE_BOTH = 'both';

// Warna border (kontrak 258.3): ungu muda setengah tua & kuning muda setengah oranye
export const BIND_COLOR_INPUT = 0x8a5fb0;
export const BIND_COLOR_OUTPUT = 0xd8a83f;

// Peran per slug NSI. Tambah di sini saat item mechanical baru dirilis.
// Logic Gate & Delay masuk ke DUAL_ROLE_SLUGS (bukan di sini) saat dirilis.
const ROLE_BY_SLUG = {
  switch: BIND_ROLE_INPUT,
  big_switch: BIND_ROLE_INPUT,   // bab 287: NSI L3 #43 — sumber sinyal/daya
  lever: BIND_ROLE_INPUT,        // bab 295: NSI L3 #44 — sumber sinyal
  delay: BIND_ROLE_BOTH,       // bab 323: NSI L3 #45 — mechanical process (dual role)
  button: BIND_ROLE_INPUT,      // bab 322: NSI L3 #37 — sumber sinyal (momentary)
  sensor_block: BIND_ROLE_INPUT, // bab 305: NSI L3 #6 — SI + sensor (sumber sinyal)
  light_bulb: BIND_ROLE_OUTPUT,
  door: BIND_ROLE_OUTPUT,        // NSI L2 #6 — output: buka/tutup lewat sinyal
  hatch: BIND_ROLE_OUTPUT,       // NSI L2 #7 — output: buka/tutup lewat sinyal
  locked_door: BIND_ROLE_OUTPUT, // NSI L3 #1 — output: buka/tutup lewat sinyal
  gate: BIND_ROLE_BOTH,         // bab 324: NSI L3 #48 — gerbang logika (peran ganda)
  display_block: BIND_ROLE_OUTPUT, // bab 325: NSI L3 #47 — output: menyalin warna
  glue: BIND_ROLE_OUTPUT,          // bab 326: NSI L3 #22 - output sekali pakai (hilang)
};

// Daftar slug NSI BERPERAN GANDA. Diisi saat NSI-nya dirilis, contoh:
//   'logic_gate', 'delay'
export const DUAL_ROLE_SLUGS = new Set(['gate']);   // bab 324: Gate = logic gate

// Istilah pemilik (konsisten dgn "transparannya 0 = padat" pada dudukan):
// "transparansi 35%" (revisi pemilik 2026-11-29) = 35% TEMBUS PANDANG ⇒ opacity 0,65.
const WALL_OPACITY = 0.65;
// Warna bohlam saat ON (dipakai applyOutput). WAJIB ada — sempat terhapus saat
// refactor border dan menyebabkan ReferenceError tertelan try/catch app
// (gejala: sinyal true tapi bohlam tetap mati).
const BULB_ON_COLOR = 0xfff0c8;

function slugOf(block) {
  const ud = block && block.userData;
  return ud ? (ud.blockSlug || ud.slug || '') : '';
}

export function isDualRoleBlock(block) {
  return DUAL_ROLE_SLUGS.has(slugOf(block));
}

export function bindRoleOf(block) {
  const slug = slugOf(block);
  if (DUAL_ROLE_SLUGS.has(slug)) return BIND_ROLE_BOTH;
  return ROLE_BY_SLUG[slug] || null;
}

function localBox(THREE, block) {
  const g = block.geometry;
  if (!g) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox;
}

/** DINDING 6 SISI transparan — HANYA muncul setelah item DIKLIK (revisi pemilik). */
function makeWallBox(THREE, size, color) {
  const geo = new THREE.BoxGeometry(size.x * 1.03 + 0.02, size.y * 1.03 + 0.02, size.z * 1.03 + 0.02);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: WALL_OPACITY,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.isBindingBorder = true;
  mesh.userData.isBindingBorderMesh = true;
  mesh.userData.isBindingWall = true;
  mesh.renderOrder = 2;
  return mesh;
}

/** KERANGKA 12 rusuk (kondisi BELUM diklik / idle). */
function makeFrame(THREE, size, color, r) {
  const hx = size.x / 2 + 0.012, hy = size.y / 2 + 0.012, hz = size.z / 2 + 0.012;
  const c = [
    new THREE.Vector3(-hx, -hy, -hz), new THREE.Vector3(hx, -hy, -hz),
    new THREE.Vector3(hx, -hy, hz), new THREE.Vector3(-hx, -hy, hz),
    new THREE.Vector3(-hx, hy, -hz), new THREE.Vector3(hx, hy, -hz),
    new THREE.Vector3(hx, hy, hz), new THREE.Vector3(-hx, hy, hz),
  ];
  const E = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const up = new THREE.Vector3(0, 1, 0);
  for (const [i, j] of E) {
    const a = c[i], b = c[j];
    const dir = new THREE.Vector3().subVectors(b, a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 6, 1, false), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    m.userData.isBindingBorderMesh = true;
    grp.add(m);
  }
  grp.userData.isBindingBorder = true;
  grp.userData.isBindingFrame = true;
  return grp;
}

export function createBindingSystem(THREE, opts = {}) {
  const scene = opts.scene;
  const getBlocks = opts.getBlocks || (() => []);
  const toast = opts.toast || (() => {});
  const MAX_DIST = opts.maxDistance ?? 40;

  let enabled = false;
  let hovered = null;      // block
  let pending = null;      // block terpilih pertama (kompatibilitas)
  // MULTI-SELECT (perintah pemilik 2026-11-29): tahan SHIFT lalu klik beberapa
  // NSI berperan SAMA → semuanya masuk daftar pilihan; klik satu NSI berperan
  // LAWAN → SEMUA pasangan langsung tersambung. Tanpa SHIFT tetap perilaku
  // lama: satu pilihan, dan sesama peran DILARANG.
  let pendingSel = [];     // daftar block terpilih (peran seragam)
  const items = new Map(); // block.uuid -> { role, box }
  const signals = new Map(); // input.uuid -> status saklar TERAKHIR (true/false)
  const outputs = new Map(); // output.uuid -> block (untuk bersihkan PointLight)
  const wires = [];        // { from, to, mesh, inputId, outputId }
  // ATURAN MUTLAK (permintaan pemilik 2026-11-29): kabel koneksi HANYA boleh
  // terlihat saat tool Binding di-equip. Saat user melepas tool, seluruh kabel
  // disembunyikan sementara TANPA menghapus datanya; saat tool dipasang lagi
  // semua kabel muncul kembali. Data koneksi tetap utuh (tidak dihapus).

  // ── BORDER ────────────────────────────────────────────────────────────
  function addBorder(block, role) {
    if (items.has(block.uuid)) return;
    const bb = localBox(THREE, block);
    if (!bb) return;
    const size = bb.getSize(new THREE.Vector3());
    const center = bb.getCenter(new THREE.Vector3());
    const color = role === BIND_ROLE_INPUT ? BIND_COLOR_INPUT : BIND_COLOR_OUTPUT;
    const wall = makeWallBox(THREE, size, color);
    wall.position.copy(center);
    wall.visible = false;                 // dinding HANYA setelah diklik
    const thin = makeFrame(THREE, size, color, 0.006);
    const thick = makeFrame(THREE, size, color, 0.013);
    thin.position.copy(center);
    thick.position.copy(center);
    thick.visible = false;
    block.add(wall); block.add(thin); block.add(thick);
    items.set(block.uuid, { role, wall, thin, thick });
  }

  /** Atur tampilan 1 item: idle=kerangka tipis, hover=kerangka tebal, klik=dinding 6 sisi. */
  function refreshVisual(block) {
    const it = items.get(block && block.uuid);
    if (!it) return;
    const sel = pendingSel.indexOf(block) >= 0;   // multi-select: semua terpilih menyala
    const hov = block === hovered;
    if (it.wall) it.wall.visible = sel;
    if (it.thin) it.thin.visible = !sel && !hov;
    if (it.thick) it.thick.visible = sel || hov;   // terpilih = kerangka tebal + dinding
  }

  function removeBorders() {
    for (const [, it] of items) {
      for (const g of [it.wall, it.thin, it.thick]) {
        if (!g) continue;
        g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
        if (g.parent) g.parent.remove(g);
      }
    }
    items.clear();
    hovered = null;
    pending = null;
    pendingSel = [];
  }

  /** Hapus border SATU item (dipakai setelah koneksi terbentuk). */
  function removeItem(block) {
    const it = items.get(block.uuid);
    if (!it) return;
    for (const g of [it.wall, it.thin, it.thick]) {
      if (!g) continue;
      g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      if (g.parent) g.parent.remove(g);
    }
    items.delete(block.uuid);
  }

  function refreshBorders() {
    for (const b of getBlocks()) {
      const role = bindRoleOf(b);
      if (role) addBorder(b, role);
    }
  }

  // ── ENABLE / DISABLE ──────────────────────────────────────────────────
  function setWiresVisible(v) {
    for (const w of wires) {
      if (w.mesh) w.mesh.visible = v;
    }
  }

  function enable() {
    if (enabled) return;
    enabled = true;
    hovered = null;
    pending = null;
    pendingSel = [];
    refreshBorders();
    // Semua koneksi lama langsung tampil lagi (data tidak pernah dihapus).
    setWiresVisible(true);
  }

  function disable() {
    enabled = false;
    removeBorders();
    // Sembunyikan kabel, JANGAN hapus: sambungan tetap tersimpan.
    setWiresVisible(false);
  }

  // ── HOVER ─────────────────────────────────────────────────────────────
  function hover(block) {
    if (!enabled) return;
    const prev = hovered;
    hovered = null;
    if (!block || !bindRoleOf(block)) {
      if (prev) refreshVisual(prev);
      return;
    }
    hovered = block;
    if (prev && prev !== block) refreshVisual(prev);
    refreshVisual(block);
  }

  // ── TITIK JANGKAR (permukaan bbox dunia menuju lawan) ─────────────────
  // ⚠️ BUGFIX 2026-11-29 (laporan pemilik): "sambungan kabel tidak tepat masuk
  // ke tubuh bohlam, malah ada jarak — area cahaya dianggap tubuh bohlam".
  // Penyebab: `Box3().setFromObject(block)` menghitung SELURUH ANAK mesh,
  // termasuk AURA sprite (3,2× lebar kaca) dan bola filamen. Akibatnya ujung
  // kabel berhenti di tepi area cahaya, bukan di permukaan kaca bohlam.
  // Sekarang bbox dihitung dari GEOMETRI BLOK SAJA (+ matrixWorld), tanpa anak.
  function bodyBox(block) {
    const g = block && block.geometry;
    if (!g || !g.boundingBox && !g.attributes) {
      return new THREE.Box3().setFromObject(block);
    }
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingBox) return new THREE.Box3().setFromObject(block);
    block.updateWorldMatrix(true, false);
    return g.boundingBox.clone().applyMatrix4(block.matrixWorld);
  }

  function anchor(block, toward) {
    const box = bodyBox(block);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const dir = new THREE.Vector3().subVectors(toward, c);
    const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z);
    const p = c.clone();
    // 0.50 = tepat di permukaan tubuh (0.55 menyisakan celah 5%).
    if (ax >= ay && ax >= az) p.x += Math.sign(dir.x || 1) * size.x * 0.50;
    else if (ay >= ax && ay >= az) p.y += Math.sign(dir.y || 1) * size.y * 0.50;
    else p.z += Math.sign(dir.z || 1) * size.z * 0.50;
    return p;
  }

  // ── KONEKSI ───────────────────────────────────────────────────────────
  // BUGFIX 2026-11-29 (laporan pemilik): "ujung kabel tidak tepat masuk ke
  // tubuh bohlam, ada jarak". Terukur: ujung kurva SUDAH di permukaan bbox,
  // tapi blob elips TERLIHAT terakhir berhenti ± ½ sel (0,0975 blok) sebelum
  // ujung → tampak celah. Solusi: tarik kedua ujung MASUK ke dalam tubuh
  // sejauh ½ sel, sehingga elips terakhir menempel/menembus permukaan.
  const WIRE_INSET = WIRE_CELL * 0.5;

  function insetEnds(from, to) {
    const d = from.distanceTo(to);
    if (!(d > 1e-4)) return;
    const ext = Math.min(WIRE_INSET, d * 0.35);
    // ARAH: 'from' masuk ke tubuh INPUT (menjauh dari to), 'to' masuk ke
    // tubuh OUTPUT (menjauh dari from). Sempat terbalik → kabel makin jauh.
    const dir = new THREE.Vector3().subVectors(to, from).normalize();
    from.addScaledVector(dir, -ext);
    to.addScaledVector(dir, ext);
  }

  // ══════════════════════════════════════════════════════════════════════
  // BAB 299 — SATU SUMBER KEBENARAN STATUS INPUT (laporan pemilik 2026-12-02)
  // ══════════════════════════════════════════════════════════════════════
  // AKAR BUG: status ON hidup di DUA tempat — `userData` blok (visual) dan
  // `signals` (logika). Clone/mirror hanya menyalin yang visual, sehingga
  // input yang TERLIHAT hijau bisa tidak dikenal sistem → bohlam MATI.
  // ATURAN BARU (generik, berlaku untuk NSI/output masa depan):
  //   1. `signals` tetap sumber utama bila ada.
  //   2. Bila belum ada, status DIBACA dari blok itu sendiri lewat pemindai
  //      generik: setiap objek di `userData` yang punya properti `on` boolean
  //      (sw/bs/lv/... apa pun namanya) dianggap status input.
  //   3. NSI masa depan dengan bentuk state eksotis cukup mendaftarkan
  //      pembaca lewat `registerInputStateReader(fn)`; tanpa itu pun sudah
  //      tertangani asalkan state-nya `{ on: boolean }`.
  // Tidak ada slug hardcode di sini → tidak ada tipe output baru yang
  // otomatis mewarisi bug ini.
  const inputStateReaders = [];   // fn(block) -> boolean | undefined
  // ⚠️ BUG TERUKUR 2026-12-13: settle mengubah userData.gateOn lebih dulu,
  // sehingga loop frame app tidak pernah melihat "perubahan" dan indikator
  // TIDAK PERNAH dibangun ulang (DATA true tapi muka tetap OFF/hitam).
  // Solusi pola existing: settle MEMBERI TAHU pemilik visual lewat callback.
  const gateVisualFns = [];       // fn(gateBlock, mode, on)
  function registerGateVisual(fn) {
    if (typeof fn === 'function' && gateVisualFns.indexOf(fn) < 0) gateVisualFns.push(fn);
  }
  function registerInputStateReader(fn) {
    if (typeof fn === 'function' && inputStateReaders.indexOf(fn) < 0) inputStateReaders.push(fn);
  }

  // ══════════════════════════════════════════════════════════════════════
  // DRIVER OUTPUT NON-BOHLAM — Door / Hatch / Locked Door (bab 320)
  // ══════════════════════════════════════════════════════════════════════
  // Output seperti bohlam cukup glow + PointLight. Door/Hatch/Locked Door
  // TIDAK punya itu — aksinya adalah mengubah `target` sudut animasi.
  //
  // ⚠️ BUG TERUKUR (2026-12-07, laporan atasan "pintu menyala terang"):
  //    deteksi driver DULU hanya lewat slug (`userData.blockSlug`). Pintu hasil
  //    restore/undo menyimpan `blockSlug = null` (BlockSimulator3D baris 20331),
  //    sehingga driver TIDAK ketemu → jatuh ke jalur BOHLAM → pintu diberi
  //    glow + aura + PointLight = "menyala terang".
  //    FIX: pencocokan WAJIB lewat FLAG interaktif (isDoor/isHatch/isLockedDoor),
  //    bukan slug. Flag ini selalu ada di SEMUA jalur pembuatan (place, clone,
  //    mirror, restore) → universal.
  //
  // ATURAN AKSI (permintaan atasan, 2026-12-07): sinyal ON = TOGGLE.
  //   • pintu TERTUTUP + sinyal ON → TERBUKA
  //   • pintu TERBUKA  + sinyal ON → TERTUTUP
  // Karena itu pemicunya EDGE (transisi OFF→ON), bukan level. ON yang
  // menetap TIDAK men-toggle berulang; clone/paint/refresh tetap idempoten.
  const outputMatchers = [];         // [{ match(block)->bool, drive(block,on,ctx) }]
  const lastOutOn = new Map();       // output.uuid -> status sinyal terakhir
  // Per-input EDGE (2026-12-12): blok BUTA (Delay mode normal) harus menerima
  // SETIAP perubahan sinyal per-input, bukan hasil OR gabungan. Tanpa ini,
  // toggle ke-2 (masih ada toggle lain ON) tidak terlihat "berubah".
  const edgeNotifiers = [];         // [{ match(block)->bool, notify(block,on) }]
  const lastInOn = new Map();        // input.uuid -> status sinyal terakhir per-input
  function registerInputEdge(target, fn) {
    if (typeof fn !== 'function') return;
    const match = (typeof target === 'function')
      ? target
      : (block) => { try { return slugOf(block) === target; } catch (e) { return false; } };
    edgeNotifiers.push({ match, notify: fn });
  }
  function notifyInputEdges(inputBlock, on) {
    // Kunci per (input, output): toggle ke-2 saat toggle ke-1 masih ON tetap
    // dihitung sebagai sinyal BARU untuk Delay yang sama.
    for (const w of wires) {
      if (w.inputId !== inputBlock.uuid) continue;
      const out = w.to;
      if (!out) continue;
      const key = inputBlock.uuid + '|' + out.uuid;
      const prev = lastInOn.has(key) ? lastInOn.get(key) : false;
      lastInOn.set(key, !!on);
      if (!!on === prev) continue;
      for (let i = 0; i < edgeNotifiers.length; i++) {
        try {
          if (edgeNotifiers[i].match(out)) edgeNotifiers[i].notify(out, !!on, inputBlock);
        } catch (e) {}
      }
    }
  }

  /**
   * Daftarkan driver output. `target` boleh:
   *  • string slug  → dicocokkan ke flag standar (door/hatch/locked_door) +
   *    blockSlug (untuk NSI masa depan yang hanya punya slug).
   *  • function     → predikat bebas `(block) => boolean`.
   * Urutan pendaftaran menentukan prioritas (yang didaftarkan lebih dulu menang).
   */
  function registerOutputDriver(target, fn) {
    if (typeof fn !== 'function') return;
    let match;
    if (typeof target === 'function') {
      match = target;
    } else if (typeof target === 'string' && target) {
      const slug = target;
      match = (block) => {
        const ud = block && block.userData;
        if (!ud) return false;
        if (slug === 'door' && (ud.isDoor || ud.blockSlug === 'door')) return true;
        if (slug === 'hatch' && (ud.isHatch || ud.blockSlug === 'hatch')) return true;
        if (slug === 'locked_door' && (ud.isLockedDoor || ud.blockSlug === 'locked_door')) return true;
        return slugOf(block) === slug;
      };
    } else {
      return;
    }
    outputMatchers.push({ match, drive: fn });
  }

  function driverFor(block) {
    for (let i = 0; i < outputMatchers.length; i++) {
      try {
        if (outputMatchers[i].match(block)) return outputMatchers[i].drive;
      } catch (e) {}
    }
    return null;
  }

  /** Block yang punya aksi interaktif sendiri (bukan lampu). Dipakai sebagai
   *  guard terakhir: output interaktif TIDAK PERNAH boleh dapat efek bohlam. */
  function isInteractiveNsi(block) {
    const ud = block && block.userData;
    if (!ud) return false;
    return !!(ud.isDoor || ud.isHatch || ud.isLockedDoor || ud.isSwitch
      || ud.isBigSwitch || ud.isLever || ud.isPumpkin
      || ud.isSmallTreasure || ud.isMediumTreasure || ud.isBigTreasure
      || ud.isButton || ud.isDelay || ud.isGate);
  }

  function readBlockState(block) {
    if (!block) return undefined;
    for (let i = 0; i < inputStateReaders.length; i++) {
      try {
        const v = inputStateReaders[i](block);
        if (typeof v === 'boolean') return v;
      } catch (e) {}
    }
    const ud = block.userData;
    if (!ud) return undefined;
    for (const k in ud) {
      if (!Object.prototype.hasOwnProperty.call(ud, k)) continue;
      const v = ud[k];
      if (v && typeof v === 'object' && typeof v.on === 'boolean') return v.on;
    }
    return undefined;
  }

  /** Adopsi status blok ke `signals` bila belum tercatat. Idempoten. */
  function adoptSignal(block) {
    if (!block) return undefined;
    if (signals.has(block.uuid)) return signals.get(block.uuid);
    const s = readBlockState(block);
    if (typeof s === 'boolean') {
      signals.set(block.uuid, s);
      return s;
    }
    return undefined;
  }

  /** Status efektif: peta dulu, lalu blok (adopsi otomatis). */
  /** Level NYATA blok saat ini (untuk sinkronisasi per frame). */
  function getSourceLevel(block) {
    if (!block) return undefined;
    const ud = block.userData || {};
    if (ud.isGate) return gateLihat(block);
    return adoptSignal(block);
  }

  function effectiveSignal(block) {
    if (!block) return false;
    if (signals.has(block.uuid)) return !!signals.get(block.uuid);
    return !!adoptSignal(block);
  }

  /** Buang SEMUA kabel yang menyentuh blok (dipakai saat blok dihapus). */
  function removeWiresOf(block) {
    if (!block) return 0;
    let dibuang = 0;
    for (let i = wires.length - 1; i >= 0; i--) {
      const w = wires[i];
      if (w.inputId === block.uuid || w.outputId === block.uuid) {
        if (w.mesh) { try { w.mesh.parent && w.mesh.parent.remove(w.mesh); } catch (e) {} }
        wires.splice(i, 1); dibuang++;
      }
    }
    if (dibuang) {
      try { settleGates(); } catch (e) {}
      try { updateWires(); } catch (e) {}
    }
    return dibuang;
  }

  /**
   * Buang peta sinyal lalu adopsi ulang dari keadaan blok.
   * Dipakai UNDO/REDO: peta `signals` adalah cache, keadaan blok adalah
   * kebenaran. Tanpa ini, undo mengembalikan Lever ke OFF tetapi cache masih
   * ON -> Lever "on terus" dan Glue dihantam sinyal ON lagi (laporan pemilik).
   */
  function syncSignalsFromBlocks() {
    signals.clear();
    try { lastInOn.clear(); } catch (e) {}
    for (const blk of getBlocks()) {
      try { adoptSignal(blk); } catch (e) {}
    }
    try { settleGates(); } catch (e) {}
    try { updateWires(); } catch (e) {}
  }

  function startWire(input, output) {
    adoptSignal(input);   // BAB 299: input yang ON saat disambung langsung terbaca
    const ip = new THREE.Vector3(); input.getWorldPosition(ip);
    const op = new THREE.Vector3(); output.getWorldPosition(op);
    const from = anchor(input, op);
    const to = anchor(output, ip);
    insetEnds(from, to);
    const mesh = makeBindingWire(THREE, from, to, { radius: 0.05, sag: 0.42, repeat: 2 });
    mesh.visible = enabled;   // kabel baru ikut aturan: hanya tampil saat tool aktif
    scene.add(mesh);
    const rec = { from: input, to: output, mesh, inputId: input.uuid, outputId: output.uuid };
    // KOREKSI PEMILIK: sambungan TAK TERBATAS. Untuk Gate, port disimpan per
    // kabel (A/B bergantian) supaya memutus satu kabel tidak menggeser port lain.
    if (output.userData && output.userData.isGate) {
      // port dihitung dari jumlah kabel yang SUDAH ada (kabel ini belum masuk).
      let nAda = 0;
      for (const w of wires) if (w.outputId === output.uuid) nAda++;
      rec.port = (nAda % 2 === 0) ? 'A' : 'B';
    }
    wires.push(rec);
    // ⚠️ LOOP DELAY (laporan pemilik 2026-12-13): Delay bekerja dari TRANSISI
    // sinyal. Bila kabel disambung saat input sudah ON, tidak ada transisi yang
    // pernah dikirim -> Delay tidak pernah menangkap -> loop tidak berputar.
    // Menyambung kabel berarus = transisi naik (seperti dunia nyata).
    try { notifyInputEdges(input, gateLihat(input)); } catch (e) {}
    // BAB 324: kabel baru bisa mengubah masukan Gate → evaluasi ulang segera.
    try { settleGates(); } catch (e) {}
    // ⚠️ bab 326 GLUE (laporan pemilik 2026-12-15 "sinyal on mendarat tapi tidak
    // hilang"): kabel disambung saat sumber SUDAH ON. notifyInputEdges hanya
    // memberi tahu pendengar TRANSISI; output biasa tidak dievaluasi ulang.
    // Untuk Glue (sekali pakai) sambungan berarus WAJIB langsung dihitung.
    try {
      if (output.userData && output.userData.isGlue && outputOnFor(output.uuid)) {
        applyOutput(output, true, input);
      }
    } catch (e) {}
    return rec;
  }

  // ══════════════════════════════════════════════════════════════════════
  // BAB 298 — CLONE/MIRROR GRAF BINDING
  // ══════════════════════════════════════════════════════════════════════
  // RUMUS MUTLAK: edge (u,v) disalin HANYA bila u dan v keduanya ada di M
  // (M = Map uuidLama -> blockBaru untuk blok yang benar-benar diduplikasi).
  // Edge dengan tepat satu ujung di M dihitung `cut`; edge di luar seleksi
  // diabaikan. Satu lintasan O(|E|), lookup Map O(1), tanpa nested loop.
  // Notifikasi (di app) hanya informasi — fungsi ini tidak memaksa apa pun.
  function cloneConnections(M) {
    if (!M || !M.size) return { copied: 0, cut: 0, total: 0, adopted: 0, msGraph: 0 };
    // FASE 0 (BAB 299): STATUS dulu, kabel belakangan. Setiap blok hasil yang
    // berperan INPUT/BOTH mewarisi status dari userData hasil duplikasi —
    // BERLAKU JUGA saat belum ada kabel sama sekali. Inilah akar laporan
    // pemilik: "input hijau hasil clone disambung ke output → bohlam mati".
    let adopted = 0;
    for (const nb of M.values()) {
      if (!nb || bindRoleOf(nb) === BIND_ROLE_OUTPUT) continue;
      if (signals.has(nb.uuid)) continue;
      const s = readBlockState(nb);
      if (typeof s === 'boolean') { signals.set(nb.uuid, s); adopted++; }
    }
    if (!wires.length) return { copied: 0, cut: 0, total: 0, adopted, msGraph: 0 };
    const snapshot = wires.slice();          // jangan iterasi kabel baru
    const existing = new Set();
    for (const w of snapshot) existing.add(w.inputId + '|' + w.outputId);
    const pairs = [];
    let cut = 0;
    // FASE 1 (graf): filter + pemetaan identitas saja. Diukur terpisah.
    const _t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    for (const w of snapshot) {
      const a = M.has(w.inputId), b = M.has(w.outputId);
      if (a && b) {
        const ni = M.get(w.inputId), no = M.get(w.outputId);
        if (!ni || !no) continue;
        const key = ni.uuid + '|' + no.uuid;
        if (existing.has(key)) continue;      // idempoten per pasangan
        existing.add(key);
        pairs.push([ni, no, w]);
      } else if (a || b) {
        cut++;
      }
    }
    const _t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    // FASE 2 (mesh): baru buat kabel setelah rencana graf final.
    let _portFixed = false;
    for (const [ni, no, w] of pairs) {
      const rec = startWire(ni, no);
      // port Gate ikut tersalin 1:1 dari kabel sumber (struktur dipertahankan);
      // tanpa ini, clone dengan banyak kabel bisa menukar A/B.
      if (rec && w.port && no.userData && no.userData.isGate) { rec.port = w.port; _portFixed = true; }
      // Status saklar ikut: clone INPUT yang ON tetap ON.
      if (signals.has(w.inputId)) signals.set(ni.uuid, signals.get(w.inputId));
    }
    if (_portFixed) { try { settleGates(); } catch (e) {} }
    if (pairs.length) refreshOutputs();
    return { copied: pairs.length, cut, total: snapshot.length, adopted, msGraph: +(_t1 - _t0).toFixed(2) };
  }

  /** Status gabungan output: OR dari SEMUA input yang terhubung (kontrak logika). */
  function outputOnFor(outputId) {
    // BAB 324: Gate punya 2 input (A, B) + logika sendiri, BUKAN OR biasa.
    const gateBlk = gateBlockById(outputId);
    if (gateBlk && gateBlk.userData && gateBlk.userData.isGate) {
      const p = gatePorts(gateBlk);
      const m = gateBlk.userData.gate || { op: 'AND', not: false };
      return evalGateFn(m.op, m.not, p.a, p.b, p.n);   // n<=1 -> buffer
    }
    for (const w of wires) {
      if (w.outputId !== outputId) continue;
      // BAB 299: status dibaca efektif (peta → blok) supaya input hasil
      // clone/mirror yang ON tidak pernah dianggap mati.
      if (w.from ? effectiveSignal(w.from) : signals.get(w.inputId) === true) return true;
    }
    return false;
  }

  /** Warna cat output (bulb) — dibaca dari material.userData.paintColor. */
  function paintedColorOf(block) {
    if (!block) return null;
    const mats = Array.isArray(block.material) ? block.material : [block.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      const hex = m && m.userData && m.userData.paintColor;
      if (hex) return hex;
    }
    return null;
  }

  /** Sumber ON PERTAMA (urutan kabel) untuk sebuah output = pemenang salin
   *  warna (skenario 1 atasan: "yang disambung pertama itulah yang dicopy"). */
  function sumberAktifPertama(outputId) {
    const kandidat = [];
    for (let i = 0; i < wires.length; i++) {
      const w = wires[i];
      if (w.outputId !== outputId || !w.from) continue;
      if (!gateLihat(w.from)) continue;
      kandidat.push({ i, blk: w.from });
    }
    kandidat.sort((a, b) => a.i - b.i);
    return kandidat[0] || null;
  }

  function applyOutput(block, on, sumber) {
    // ── bab 326: GLUE - output SEKALI PAKAI: sekali menerima ON, langsung hilang.
    // Idempoten di mulaiHilangGlue (sinyal berulang tidak memicu dua kali).
    if (block && block.userData && block.userData.isGlue) {
      if (on) { try { mulaiHilangGlue(THREE, block, {}); } catch (e) {} }
      lastOutOn.set(block.uuid, !!on);
      return;
    }
    // ── bab 325: DISPLAY BLOCK — output khusus yang MENYALIN WARNA ──
    // Bukan lampu: tidak boleh dapat glow/aura/PointLight (guard interaktif di
    // bawah sudah menanganinya), tetapi butuh aksi sendiri per sinyal.
    if (block && block.userData && block.userData.isDisplay) {
      const ud = block.userData;
      try {
        terimaSinyalDisplay(THREE, block, !!on, sumber || ud.__displaySumber,
          Date.now(), { urutan: ud.__displayUrutan || 0 });
      } catch (e) {}
      lastOutOn.set(block.uuid, !!on);
      return;
    }
    // ── OUTPUT BER-DRIVER (bab 320): Door / Hatch / Locked Door, dan SEMUA
    //    output non-bohlam masa depan (daya gerak, terbang, dll). ──
    // Dijalankan SEBELUM logika bohlam. Bila blok punya driver, driver yang
    // menangani aksinya; glow/aura/PointLight bohlam dilewati.
    const drv = driverFor(block);
    if (drv) {
      const prev = lastOutOn.has(block.uuid) ? lastOutOn.get(block.uuid) : false;
      const changed = !!on !== prev;
      lastOutOn.set(block.uuid, !!on);
      // Setiap TRANSISI sinyal (naik ke ON atau turun ke OFF) = toggle.
      // Saklar yang tetap ON/OFF tidak toggle berulang (idempoten).
      if (changed) {
        try { drv(block, !!on, { prev }); } catch (e) {}
      }
      return;
    }
    // ── GUARD MUTLAK (2026-12-07): NSI INTERAKTIF BUKAN LAMPU ──
    // Kalau blok punya aksi interaktif sendiri (pintu/palka/saklar/tuas/peti/
    // dll) tapi BELUM punya driver, JANGAN pernah beri efek bohlam. Tanpa guard
    // ini, blok interaktif yang tidak terdaftar akan "menyala terang"
    // (glow + aura + PointLight) — bug nyata yang dilaporkan atasan.
    if (isInteractiveNsi(block)) {
      lastOutOn.set(block.uuid, !!on);
      return;
    }
    // ── ATURAN (laporan pemilik 2026-11-29): MATERIAL BOHLAM TIDAK DISENTUH ──
    // Bug "tiba-tiba jadi transparan lalu normal" berasal dari mutasi material
    // (color/opacity/transparent). Sekarang ON/OFF hanya lewat:
    //   1) glow shell aditif (anak block, ikut terhapus bersama block),
    //   2) PointLight (didaftarkan ke `outputs` agar bisa dibersihkan).
    // Material asli 100% tidak diubah → transparansi konstan.
    //
    // WARNA CAHAYA (permintaan pemilik 2026-11-29): kalau bohlam SUDAH DICAT,
    // cahayanya WAJIB ikut warna cat itu — bukan selalu kuning hangat. Hex cat
    // diambil dari material.userData.paintColor (disimpan tool Paint).
    const pc = paintedColorOf(block);
    // Bbox dipakai bareng oleh filamen, aura, dan ukuran halo.
    const g = block.geometry;
    if (g && !g.boundingBox) g.computeBoundingBox();
    const bb = g && g.boundingBox ? g.boundingBox : null;
    const size = bb ? bb.getSize(new THREE.Vector3()) : new THREE.Vector3(0.3, 0.45, 0.3);
    const center = bb ? bb.getCenter(new THREE.Vector3()) : new THREE.Vector3();
    const topY = bb ? bb.max.y : 0.225;

    let glow = block.userData.__bindGlow;
    if (!glow) {
      // INDIKATOR NYALA di DALAM kepala bohlam (revisi pemilik 2026-11-29).
      // Ini aman sekarang karena kaca memakai depthWrite:true — sebelumnya
      // filamen dalam bisa muncul/hilang menurut sudut (artefak urutan blend).
      // Revisi 2026-11-29 (permintaan pemilik: "kurang terang"): bola filamen
      // diperbesar 0,16 → 0,26 lebar kaca supaya nyala terlihat jelas.
      const r = Math.max(0.02, Math.min(size.x, size.z) * 0.26);
      glow = new THREE.Mesh(
        new THREE.SphereGeometry(r, 18, 14),
        new THREE.MeshBasicMaterial({ color: 0xfff3c4, toneMapped: false, fog: false })
      );
      // pusat bola kaca ≈ 33% dari atas bbox
      glow.position.set(center.x, topY - size.y * 0.33, center.z);
      glow.visible = false;
      glow.renderOrder = 4;
      glow.userData.isBindGlow = true;
      block.add(glow);
      block.userData.__bindGlow = glow;
    }
    // Filamen + PointLight mengikuti warna cat (default: kuning hangat).
    if (glow.material && glow.material.color) glow.material.color.set(pc || 0xfff3c4);
    glow.visible = !!on;

    // ── AURA CAHAYA (permintaan pemilik 2026-11-29: "pancaran cahaya di
    // sekitarnya masih lemah") ──
    // Sprite additif radial di sekeliling bohlam. Hanya tampil saat ON,
    // warnanya ikut warna cat, dan TIDAK menyentuh material bohlam sama
    // sekali (material kaca tetap utuh → tidak ada bug transparansi).
    let aura = block.userData.__bindAura;
    if (!aura) {
      aura = new THREE.Sprite(getAuraMaterialFor(THREE, pc || '#fff3c4'));
      aura.position.set(center.x, topY - size.y * 0.33, center.z);
      // 2,7× lebar kaca (tahap 2 penurunan 2026-11-29: 3,2× → 2,9× → 2,7×).
      aura.scale.setScalar(Math.max(size.x, size.z) * 2.7);
      // renderOrder 1 = DI BELAKANG kabel (kabel renderOrder 3). Sebelumnya 5
      // membuat halo menutupi ujung kabel → pemilik melihat "celah" padahal
      // kabelnya sudah masuk ke tubuh bohlam.
      aura.renderOrder = 1;
      aura.userData.isBindAura = true;
      block.add(aura);
      block.userData.__bindAura = aura;
    }
    try { aura.material = getAuraMaterialFor(THREE, pc || '#fff3c4'); } catch (e) {}
    aura.scale.setScalar(Math.max(size.x, size.z) * 2.7);
    aura.visible = !!on;

    let l = block.userData.__bindLight;
    if (!l) {
      // Intensitas 4 → 9 & jangkauan 6 → 9 (permintaan pemilik: pancaran
      // sekitar kurang terasa). Warna tetap ikut warna cat.
      l = new THREE.PointLight(0xffd9a0, 0, 9, 2);
      scene.add(l);
      block.userData.__bindLight = l;
      outputs.set(block.uuid, block);
    }
    l.color.set(pc || 0xffd9a0);
    const wp = new THREE.Vector3();
    block.getWorldPosition(wp);
    // FIX (laporan pemilik 2026-11-29): cahaya JANGAN di dalam bola kaca —
    // specular dari dalam membuat kaca tampak berubah transparan menurut
    // sudut kamera. Tempatkan 0,05 unit DI ATAS bohlam.
    l.position.copy(wp).add(new THREE.Vector3(0, 0.05, 0));
    l.intensity = on ? 6 : 0;   // tahap 2 penurunan (2026-11-29): 9 → 7 → 6
  }

  /** Paksa semua output menghitung ulang status + WARNA CAHAYA.
   *  Dipakai app setelah paint: bohlam yang sudah menyala langsung berubah
   *  warna cahayanya tanpa perlu dimatikan-nyalakan dulu.
   *  ⚠️ FIX 2026-11-29: output yang kabelnya BARU DIPUTUS tidak lagi muncul di
   *  `wires`, jadi harus tetap dikunjungi lewat daftar `outputs` — kalau tidak,
   *  lampunya tetap menyala setelah sambungan diputus. */
  function refreshOutputs() {
    const outs = new Map();
    for (const w of wires) {
      if (!outs.has(w.outputId)) outs.set(w.outputId, w.to);
    }
    for (const [id, blk] of outputs) {
      if (!outs.has(id)) outs.set(id, blk);
    }
    for (const [outId, outBlock] of outs) {
      const src = sumberAktifPertama(outId);
      applyOutput(outBlock, outputOnFor(outId), src && src.blk);
    }
  }

  /** Teruskan status sinyal EKSPLISIT dari app (bukan dari sw.on yang tak pernah diubah). */
  function setSignal(inputBlock, on) {
    signals.set(inputBlock.uuid, !!on);
    // Setiap perubahan sinyal per-input diteruskan ke blok BUTA (mis. Delay).
    try { notifyInputEdges(inputBlock, !!on); } catch (e) {}
    // ⚠️ URUTAN PENTING (bug pemilik 2026-12-13): Gate harus dievaluasi DULU
    // (seluruh rantai, banyak tick) SEBELUM output disebar. Kalau disebar dulu,
    // gerbang di belakang membaca nilai lama, dan karena tidak ada perubahan
    // berikutnya ia tak pernah update ("nyala terus" / "tidak nyala").
    try { settleGates(); } catch (e) {}
    // LOGIKA GABUNGAN: sebuah output menyala bila MINIMAL SATU input-nya ON
    // (OR). Sebelum fix: toggle tiap saklar menimpa output → 2 saklar ke 1
    // bohlam membuat bohlam ikut mati walau saklar lain masih ON.
    const outs = new Map();
    for (const w of wires) {
      if (!outs.has(w.outputId)) outs.set(w.outputId, w.to);
    }
    for (const [outId, outBlock] of outs) {
      const src = sumberAktifPertama(outId);
      applyOutput(outBlock, outputOnFor(outId), src && src.blk);
    }
  }

  function signalOf(inputBlock) {
    return effectiveSignal(inputBlock);
  }

  // ══════════════════════════════════════════════════════════════════════
  // BAB 324 + KOREKSI PEMILIK (2026-12-13) — GATE 2 PORT, SAMBUNGAN TAK
  // TERBATAS. Aturan mutlak pemilik: "sambungan kabel input dan output tak
  // terbatas bagi SEMUA NSI mechanical" → Gate TIDAK boleh menolak kabel.
  //  • Setiap kabel menyimpan port-nya sendiri (`w.port = 'A' | 'B'`).
  //    Kabel 1 → A, kabel 2 → B, kabel 3+ → A/B bergantian. Karena port
  //    DISIMPAN PER KABEL, memutus kabel A tidak pernah menggeser B
  //    (persis aturan BAB 258).
  //  • Nilai port = OR dari SEMUA kabel yang menempati port itu (multi-input
  //    sah, seperti outputOnFor untuk bohlam).
  //  • Tanpa kabel = false (kecuali NOT: input 0 → 1 = sumber listrik SAH,
  //    keputusan pemilik).
  // ══════════════════════════════════════════════════════════════════════
  function assignGatePort(gateBlock) {
    let n = 0;
    for (const w of wires) if (w.outputId === gateBlock.uuid) n++;
    return (n % 2 === 0) ? 'A' : 'B';
  }

  /** Cari blok Gate dari daftar blok app (bukan `items` yang hanya berisi
   *  blok ber-border). ⚠️ TERUKUR: memakai `items` saja membuat Gate yang baru
   *  ditempatkan / belum di-reconcile TIDAK PERNAH dievaluasi. */
  function gateBlockById(id) {
    for (const b of getBlocks()) {
      if (b && b.uuid === id) return (b.userData && b.userData.isGate) ? b : null;
    }
    return null;
  }

  // ⚠️ BUG PEMILIK 2026-12-13 TERUKUR: gerbang di belakang NAND/NOR/XNOR tidak
  // nyala. AKAR: nilai sumber dibaca dari `signals` (basi) padahal Gate punya
  // keluaran hasil logika sendiri. Sekarang blok yang punya keadaan turunan
  // (Gate) dibaca SEGAR dari hasil logikanya; blok lain tetap dari peta.
  function gateLihat(blk) {
    // Gate dibaca SEGAR dari hasil logikanya; blok lain (termasuk Delay, yang
    // meneruskan level lewat setSignal) dibaca dari peta sinyal.
    if (blk && blk.userData && blk.userData.isGate) return blk.userData.gateOn === true;
    return effectiveSignal(blk);
  }

  function gatePorts(gateBlock) {
    if (!gateBlock) return { a: false, b: false, n: 0 };
    let a = false, b = false, n = 0;
    for (const w of wires) {
      if (w.outputId !== gateBlock.uuid) continue;
      n++;
      const v = w.from ? gateLihat(w.from) : signals.get(w.inputId) === true;
      if (w.port === 'B') { if (v) b = true; } else { if (v) a = true; }
    }
    return { a, b, n };
  }

  /** Evaluasi ulang SEMUA Gate (settle simultan, Jacobi; maks min(2N+2,64)
   *  tick). Osilasi → tahan nilai terakhir, kembalikan { stable:false }.
   *  Settle dipanggil setiap perubahan (sinyal, kabel, mode, clone, undo). */
  function settleGates() {
    const gates = [];
    const seen = new Set();
    for (const blk of getBlocks()) {
      if (blk && blk.userData && blk.userData.isGate && !seen.has(blk.uuid)) {
        seen.add(blk.uuid); gates.push(blk);
      }
    }
    if (!gates.length) return { stable: true, ticks: 0 };
    const maxTicks = Math.min(2 * gates.length + 2, 64);

    const hitung = () => gates.map((g) => {
      const m = g.userData.gate || { op: 'AND', not: false };
      const p = gatePorts(g);
      return { g, v: evalGateFn(m.op, m.not, p.a, p.b, p.n) };   // n<=1 -> buffer
    });

    /** Terapkan satu langkah: tulis peta dulu, ubah data, baru sebar. */
    const terapkan = (next) => {
      for (const { g, v } of next) signals.set(g.uuid, v);
      let changed = false;
      for (const { g, v } of next) {
        if (g.userData.gateOn !== v) { g.userData.gateOn = v; changed = true; }
      }
      if (!changed) return false;
      for (const { g, v } of next) {
        const gm = g.userData.gate || { op: 'AND', not: false };
        for (let i = 0; i < gateVisualFns.length; i++) {
          try { gateVisualFns[i](g, gm, v); } catch (e) {}
        }
        for (const w of wires) {
          if (w.inputId === g.uuid && w.to) {
            try { applyOutput(w.to, outputOnFor(w.outputId), g); } catch (e) {}
          }
        }
      }
      return true;
    };

    // ⚠️ LOOP / CLOCK (laporan pemilik 2026-12-13 "loop tidak berkedip"):
    // loop NOT tidak punya titik tetap. Dulu settle berhenti di batas tick
    // dengan paritas yang SAMA tiap panggilan -> tidak pernah berubah.
    // Sekarang: deteksi siklus (keadaan berulang). Bila bersiklus, maju SATU
    // langkah lalu berhenti -> tiap frame keadaan berganti = BERKEDIP.
    const kunjungan = new Map();
    for (let tick = 0; tick < maxTicks; tick++) {
      const kunci = gates.map((g) => (g.userData.gateOn ? '1' : '0')).join('');
      if (kunjungan.has(kunci)) {
        terapkan(hitung());            // satu langkah supaya berkedip
        return { stable: false, oscillating: true, ticks: tick };
      }
      kunjungan.set(kunci, tick);
      if (!terapkan(hitung())) return { stable: true, ticks: tick };
    }
    return { stable: false, ticks: maxTicks };
  }

  function isConnectedInput(block) {
    if (!block || bindRoleOf(block) !== BIND_ROLE_INPUT) return false;
    return wires.some(w => w.inputId === block.uuid);
  }

  /** Toggle memakai state internal sistem (fallback bila app tidak kirim state). */
  function toggleSwitch(block) {
    setSignal(block, !signalOf(block));
  }

  /** Hapus kabel berdasarkan pasangan input/output (dipakai toggle putus). */
  function removeWireByPair(inputId, outputId) {
    for (let i = wires.length - 1; i >= 0; i--) {
      const w = wires[i];
      if (w.inputId === inputId && w.outputId === outputId) {
        if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
        if (w.mesh.geometry) w.mesh.geometry.dispose();
        if (w.mesh.material) {
          const mats = Array.isArray(w.mesh.material) ? w.mesh.material : [w.mesh.material];
          for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); }
        }
        wires.splice(i, 1);
        // graf berubah -> Gate wajib dievaluasi ulang (port A/B bergeser,
        // jumlah kabel turun dari 2 ke 1 = kembali ke buffer).
        try { settleGates(); } catch (e) {}
        return true;
      }
    }
    return false;
  }

  // ── KLIK ──────────────────────────────────────────────────────────────
  function click(block, opts) {
    if (!enabled) return { ok: false, reason: 'disabled' };
    const shift = !!(opts && opts.shift);
    const role = bindRoleOf(block);
    if (!role) {
      toast.warning('Item ini bukan NSI mechanical (tidak punya peran input/output).');
      return { ok: false, reason: 'no-role' };
    }
    const clearSel = () => {
      const prev = pendingSel.slice();
      pendingSel = [];
      pending = null;
      prev.forEach(b => refreshVisual(b));
    };
    const roleLabel = (r) => (r === BIND_ROLE_INPUT ? 'INPUT'
      : (r === BIND_ROLE_OUTPUT ? 'OUTPUT' : 'PERAN GANDA'));

    // ── Pilih pertama: INPUT maupun OUTPUT sama-sama boleh (revisi pemilik
    //    2026-11-29: output→input tetap bisa disambung, sistem yang
    //    mengoreksi arahnya menjadi INPUT → OUTPUT). ──
    if (!pendingSel.length) {
      pendingSel = [block];
      pending = block;
      refreshVisual(block);      // klik → DINDING 6 sisi transparan muncul
      if (role === BIND_ROLE_BOTH) {
        toast.success('Item BERPERAN GANDA terpilih (bisa jadi INPUT atau OUTPUT). Klik item lawan untuk menyambung.');
        return { ok: true, step: 'both-selected' };
      }
      if (role === BIND_ROLE_INPUT) {
        toast.success('INPUT terpilih. Klik OUTPUT (contoh: Light Bulb). Tahan SHIFT untuk pilih banyak INPUT.');
        return { ok: true, step: 'input-selected' };
      }
      toast.success('OUTPUT terpilih. Klik INPUT — arah dikoreksi otomatis. Tahan SHIFT untuk pilih banyak OUTPUT.');
      return { ok: true, step: 'output-selected' };
    }

    // Klik item yang SUDAH terpilih
    if (pendingSel.indexOf(block) >= 0) {
      if (shift && pendingSel.length > 1) {
        // SHIFT + klik item terpilih = keluarkan dari daftar pilihan
        pendingSel = pendingSel.filter(b => b !== block);
        pending = pendingSel[0] || null;
        refreshVisual(block);
        toast('Dikeluarkan dari pilihan (SHIFT+klik).');
        return { ok: true, step: 'deselected-one' };
      }
      clearSel();
      refreshVisual(block);
      toast('Pilihan dibatalkan.');
      return { ok: true, step: 'cancelled' };
    }

    const pendingRole = bindRoleOf(pendingSel[0]);

    // ── PERAN SAMA ────────────────────────────────────────────────────────
    // PERAN GANDA (BAB 277): dua item peran ganda TIDAK PERNAH ilegal —
    // mereka boleh saling menyambung; arah ditentukan konteks (yang dipilih
    // lebih dulu = INPUT). Aturan "ilegal" hanya untuk INPUT/OUTPUT murni.
    if (pendingRole === role && role !== BIND_ROLE_BOTH) {
      // SHIFT = MULTI-SELECT (perintah pemilik 2026-11-29): boleh menumpuk
      // banyak INPUT atau banyak OUTPUT, lalu disambungkan sekaligus.
      if (shift) {
        pendingSel.push(block);
        pending = pendingSel[0];
        refreshVisual(block);
        const n = pendingSel.length;
        toast.success(n + ' ' + roleLabel(role) +
          ' terpilih. Klik satu ' + (role === BIND_ROLE_INPUT ? 'OUTPUT' : 'INPUT') +
          ' untuk menyambungkan SEMUANYA.');
        return { ok: true, step: 'multi-select', count: n };
      }
      // TANPA SHIFT: sesama peran tetap ILLEGAL (kontrak BAB 259).
      if (role === BIND_ROLE_INPUT) {
        toast.error('DILARANG: INPUT → INPUT. Tahan SHIFT untuk memilih BANYAK INPUT sekaligus.');
        return { ok: false, reason: 'input-input' };
      }
      toast.error('DILARANG: OUTPUT → OUTPUT. Tahan SHIFT untuk memilih BANYAK OUTPUT sekaligus.');
      return { ok: false, reason: 'output-output' };
    }

    // ── PERAN LAWAN → SAMBUNGKAN (satu atau SEMUA pilihan) ────────────────
    // Arah FAKTA selalu INPUT → OUTPUT (kontrak 258.2). Bila yang dipilih
    // lebih dulu OUTPUT, sistem mengoreksi (bukan menolak).
    //
    // PERAN GANDA (BAB 277): Logic Gate & Delay bisa jadi INPUT maupun OUTPUT.
    // Untuk pasangan yang melibatkan item peran ganda, arah ditentukan oleh
    // lawannya; dua item peran ganda → yang dipilih lebih dulu = input.
    const resolvePair = (a, b) => {
      const ra = bindRoleOf(a);
      const rb = bindRoleOf(b);
      if (ra === BIND_ROLE_BOTH && rb === BIND_ROLE_BOTH) return { inp: a, out: b, dual: true };
      if (ra === BIND_ROLE_BOTH) return rb === BIND_ROLE_INPUT ? { inp: b, out: a, dual: true } : { inp: a, out: b, dual: true };
      if (rb === BIND_ROLE_BOTH) return ra === BIND_ROLE_INPUT ? { inp: a, out: b, dual: true } : { inp: b, out: a, dual: true };
      return ra === BIND_ROLE_INPUT ? { inp: a, out: b, dual: false } : { inp: b, out: a, dual: false };
    };
    const firstPair = resolvePair(pendingSel[0], block);
    const corrected = !firstPair.dual && pendingRole !== BIND_ROLE_INPUT;
    const group = pendingSel.slice();

    // Pasangan yang sudah ada vs yang masih perlu dibuat.
    const pairs = group.map(b => resolvePair(b, block));
    const existsFlags = pairs.map(p => wires.some(w => w.inputId === p.inp.uuid && w.outputId === p.out.uuid));
    const missingCount = existsFlags.filter(f => !f).length;

    // ── PUTUS MASSAL (perintah pemilik 2026-11-29) ────────────────────────
    // Logika: kalau SELURUH item yang dipilih SUDAH tersambung ke target yang
    // diklik, maka klik itu berarti MEMUTUS semuanya (bukan menambah).
    // Ini kebalikan dari "sebagian sudah, sebagian belum" — yang tetap
    // menyambungkan yang belum (dan melewati yang sudah).
    if (group.length > 1 && missingCount === 0) {
      let removed = 0;
      for (let i = 0; i < pairs.length; i++) {
        if (!existsFlags[i]) continue;
        if (removeWireByPair(pairs[i].inp.uuid, pairs[i].out.uuid)) removed++;
      }
      clearSel();
      hovered = null;
      group.forEach(b => refreshVisual(b));
      refreshVisual(block);
      refreshOutputs();   // output yang ditinggal input-nya harus ikut padam
      toast.success(removed + ' koneksi DIPUTUS sekaligus (semua pilihan sudah tersambung ke target itu).');
      return { ok: true, step: 'disconnected-multi', count: removed };
    }

    // TOGGLE PUTUS hanya untuk pemilihan TUNGGAL tanpa SHIFT (perilaku lama):
    // klik ulang pasangan yang sama = putus koneksi (BAB 261).
    if (group.length === 1 && !shift) {
      const inp = firstPair.inp;
      const outB = firstPair.out;
      if (removeWireByPair(inp.uuid, outB.uuid)) {
        clearSel();
        hovered = null;
        for (const b of [inp, outB]) refreshVisual(b);
        refreshOutputs();
        toast.success('Koneksi DIPUTUS (klik ulang pasangan yang sama).');
        return { ok: true, step: 'disconnected' };
      }
    }

    let connected = 0;
    let skipped = 0;
    for (let i = 0; i < group.length; i++) {
      if (existsFlags[i]) { skipped++; continue; }
      const pair = pairs[i];
      startWire(pair.inp, pair.out);
      applyOutput(pair.out, outputOnFor(pair.out.uuid));   // input ON → output ikut nyala
      connected++;
    }

    clearSel();
    hovered = null;
    for (const b of group) refreshVisual(b);
    refreshVisual(block);

    if (connected === 0 && skipped > 0) {
      toast('Pasangan ini sudah tersambung — tidak ada yang ditambahkan.');
      return { ok: true, step: 'already-connected', skipped };
    }
    if (group.length > 1) {
      toast.success(connected + ' sambungan dibuat sekaligus' +
        (skipped ? ' (' + skipped + ' dilewati karena sudah ada)' : '') + '.');
      return { ok: true, step: 'connected-multi', count: connected, skipped, corrected };
    }
    if (corrected) {
      toast.success('Arah DIKOREKSI otomatis: OUTPUT → INPUT menjadi INPUT → OUTPUT.');
    } else {
      toast.success('Tersambung: INPUT → OUTPUT. Tekan saklar untuk menyalakan.');
    }
    return { ok: true, step: 'connected', corrected };
  }

  // ── SELECT BOX (perintah pemilik 2026-11-29) ───────────────────────────
  // Semua helper di bawah dipakai app saat marquee (drag) pada tool Binding.
  function setPendingSelection(list) {
    const prev = pendingSel.slice();
    pendingSel = list.slice();
    pending = pendingSel[0] || null;
    prev.forEach(b => refreshVisual(b));
    pendingSel.forEach(b => refreshVisual(b));
  }

  /** Analisis hasil SELECT BOX. Bila isinya CAMPURAN input+output, sistem
   *  TIDAK memilih apa pun — app wajib menampilkan guard (pilihan user).
   *  CATATAN (BAB 276): pengecualian campuran HANYA untuk Logic Gate & Delay
   *  (belum dirilis). Light Bulb = OUTPUT biasa → campur Switch+Bulb TETAP
   *  ilegal dan WAJIB memicu guard. */
  function selectFromBox(blocks) {
    const list = (blocks || []).filter(b => bindRoleOf(b));
    if (!list.length) return { ok: false, reason: 'empty' };
    const ins = list.filter(b => bindRoleOf(b) === BIND_ROLE_INPUT);
    const outs = list.filter(b => bindRoleOf(b) === BIND_ROLE_OUTPUT);
    const duals = list.filter(b => bindRoleOf(b) === BIND_ROLE_BOTH);
    // Campuran HANYA dihitung dari peran MURNI. Item peran ganda (Logic Gate
    // / Delay) tidak pernah membuat kotak jadi ilegal — mereka boleh ikut
    // pilihan peran mana pun (BAB 277).
    if (ins.length && outs.length) {
      // Campuran: bersihkan pilihan (tidak memihak), app menampilkan guard.
      setPendingSelection([]);
      return { ok: false, reason: 'mixed', inputs: ins.length, outputs: outs.length, duals: duals.length, blocks: list };
    }
    const role = ins.length ? BIND_ROLE_INPUT : (outs.length ? BIND_ROLE_OUTPUT : BIND_ROLE_BOTH);
    setPendingSelection(list);
    return { ok: true, role, count: list.length };
  }

  /** Terapkan hanya SATU peran dari hasil box (dipilih sendiri oleh user
   *  lewat guard). Sistem tidak pernah memaksa peran.
   *  Item PERAN GANDA selalu ikut: mereka bisa berperan sebagai input maupun
   *  output, jadi tidak pernah dikeluarkan oleh filter peran (BAB 277). */
  function selectRoleFromBox(role, blocks) {
    const list = (blocks || []).filter(b => {
      const r = bindRoleOf(b);
      return r === role || r === BIND_ROLE_BOTH;
    });
    if (!list.length) return { ok: false, reason: 'empty-role' };
    setPendingSelection(list);
    return { ok: true, role, count: list.length };
  }

  function clearPendingSelection() {
    setPendingSelection([]);
  }

  /** HAPUS SEMUA BINDING (perintah pemilik 2026-11-29): buang seluruh kabel
   *  koneksi + sinyal tersimpan, kosongkan pilihan, lalu padamkan semua
   *  output. Border item TIDAK dihapus (item tetap bisa dipilih lagi). */
  function clearAllBindings() {
    const n = wires.length;
    resetWires();
    signals.clear();
    // bab 320: status sinyal output ikut direset supaya sambung-ulang setelah
    // "Hapus semua" tetap bisa memicu aksi (edge OFF→ON) seperti pertama kali.
    lastOutOn.clear();
    pendingSel = [];
    pending = null;
    hovered = null;
    refreshOutputs();
    return n;
  }

  function selectionInfo() {
    const roles = { input: 0, output: 0, both: 0 };
    pendingSel.forEach(b => { const r = bindRoleOf(b); if (r) roles[r]++; });
    return { count: pendingSel.length, roles };
  }

  // ── UPDATE per frame ──────────────────────────────────────────────────
  /** Sinkronkan state dengan scene: buang kabel/border milik item yang hilang. */
  function reconcile() {
    const live = new Set();
    for (const b of getBlocks()) live.add(b.uuid);
    let removedAny = false;
    const lostOutputs = [];
    for (let i = wires.length - 1; i >= 0; i--) {
      const w = wires[i];
      if (!live.has(w.inputId) || !live.has(w.outputId)) {
        if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
        if (w.mesh.geometry) w.mesh.geometry.dispose();
        wires.splice(i, 1);
        removedAny = true;
        if (w.to) lostOutputs.push(w.to);
      }
    }
    // ── KHUSUS DELAY MODE KOTAK (perintah atasan 2026-12-12) ──
    // Bila sumber daya (input toggle) DIHAPUS saat ON, Delay mode kotak harus
    // KEHILANGAN DAYA: jalankan kotak merah lalu matikan output.
    // HANYA Delay mode kotak (!legacy) yang diperlakukan begini; output lain
    // tidak disentuh.
    if (lostOutputs.length) {
      const stillFed = new Set();
      for (const w of wires) stillFed.add(w.outputId);
      const seen = new Set();
      for (const blk of lostOutputs) {
        if (!blk || seen.has(blk.uuid)) continue;
        seen.add(blk.uuid);
        if (stillFed.has(blk.uuid)) continue;                 // masih ada kabel lain
        const ud = blk.userData;
        if (!ud || !ud.isDelay) continue;                     // HANYA Delay
        if (ud.dl && ud.dl.legacy) continue;                  // HANYA mode kotak
        const drv = driverFor(blk);
        if (!drv) continue;
        try { drv(blk, false, { prev: true, forced: true }); } catch (e) {}
        lastOutOn.set(blk.uuid, false);
      }
    }
    // ATURAN PEMILIK (2026-12-11): input DIHAPUS = sinyal OFF bagi output.
    // Berlaku UNIVERSAL untuk semua output (sekarang & masa depan, termasuk
    // Logic Gate yang berperan ganda): output yang kehilangan SEMUA input-nya
    // WAJIB menerima transisi ON -> OFF, bukan dibiarkan "ON abadi".
    if (removedAny) {
      try { settleGates(); } catch (e) {}
      try {
        const stillFed = new Set();
        for (const w of wires) stillFed.add(w.outputId);
        // ATURAN PEMILIK (2026-12-11) — dua kasus BERBEDA:
        //  a) Blok PERAN GANDA (Delay, Logic Gate) = "penerima sekaligus penerus":
        //     input-nya hilang → WAJIB diberi tahu OFF (menangkap & menahan OFF).
        //  b) Output MURNI (lampu, pintu, dll): kabel diputus → tetap
        //     mempertahankan state terakhir (ON tetap ON), sampai disambung
        //     lagi ke input yang ber-kondisi OFF.
        for (const [id, blk] of outputs) {
          if (stillFed.has(id)) continue;
          if (!lastOutOn.get(id)) continue;
          if (bindRoleOf(blk) === BIND_ROLE_BOTH) {
            applyOutput(blk, false);      // a) penerima-penerus: OFF
          }
          // b) output murni: sengaja TIDAK diubah.
        }
      } catch (e) {}
    }
    for (const id of Array.from(items.keys())) {
      if (!live.has(id)) items.delete(id);
    }
    if (pending && !live.has(pending.uuid)) pending = null;
    // Buang item terpilih yang sudah dihapus dari scene (multi-select).
    if (pendingSel.length) {
      pendingSel = pendingSel.filter(b => live.has(b.uuid));
      pending = pendingSel[0] || null;
    }
    if (hovered && !live.has(hovered.uuid)) hovered = null;
    for (const id of Array.from(signals.keys())) {
      if (!live.has(id)) signals.delete(id);
    }
    // Bersihkan PointLight + glow milik output yang sudah dihapus (anti leak).
    for (const [id, blk] of Array.from(outputs)) {
      if (!live.has(id)) {
        if (blk.userData.__bindLight) scene.remove(blk.userData.__bindLight);
        const gl = blk.userData.__bindGlow;
        if (gl) { if (!gl.userData.__shareGeometry) gl.geometry.dispose(); gl.material.dispose(); }
        outputs.delete(id);
      }
    }
  }

  const _tmpA = new THREE.Vector3();
  const _tmpB = new THREE.Vector3();
  let last = performance.now();

  function update() {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // ── REKONSILIASI (laporan pemilik 2026-11-29): item yang DIHAPUS harus
    //    ikut memutus kabel + border. Tanpa ini koneksi "hantu" tetap ada. ──
    try { reconcile(); } catch (e) {}
    if (!wires.length) return;
    for (const w of wires) {
      w.mesh.userData.animate(dt);
      try {
        w.from.getWorldPosition(_tmpA);
        w.to.getWorldPosition(_tmpB);
        const from = anchor(w.from, _tmpB);
        const to = anchor(w.to, _tmpA);
        insetEnds(from, to);
        if (from.distanceToSquared(w.mesh.userData.__lastFrom || new THREE.Vector3(1e9, 0, 0)) > 1e-8) {
          updateWireEnds(THREE, w.mesh, from, to, { radius: 0.05, sag: 0.42 });
          w.mesh.userData.__lastFrom = from.clone();
        }
      } catch (e) { /* jangan ganggu render loop */ }
    }
  }

  function dispose() {
    disable();
    for (const [id, blk] of Array.from(outputs)) {
      if (blk.userData.__bindLight) scene.remove(blk.userData.__bindLight);
      const gl = blk.userData.__bindGlow;
      if (gl) { if (!gl.userData.__shareGeometry) gl.geometry.dispose(); gl.material.dispose(); if (gl.parent) gl.parent.remove(gl); }
      outputs.delete(id);
    }
    for (const w of wires) {
      if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
      if (w.mesh.geometry) w.mesh.geometry.dispose();
    }
    wires.length = 0;
  }

  /** KHUSUS UJI: bersihkan kabel tanpa membuang sistem (dipakai harness). */
  function resetWires() {
    for (const w of wires) {
      if (w.mesh.parent) w.mesh.parent.remove(w.mesh);
      if (w.mesh.geometry) w.mesh.geometry.dispose();
    }
    wires.length = 0;
  }

  // ══════════════════════════════════════════════════════════════════════
  // SNAPSHOT / RESTORE KONEKSI (bab 321, laporan atasan 2026-12-07)
  // ══════════════════════════════════════════════════════════════════════
  // Identitas koneksi = INDEKS blok di `getBlocks()`, BUKAN uuid.
  // Alasan: undo/redo menghancurkan semua mesh dan membuat ulang dengan uuid
  // BARU, tetapi URUTAN array sama persis dengan urutan snapshot. Indeks jadi
  // jangkar stabil tanpa perlu `bindId` khusus — bekerja untuk SEMUA sistem
  // koneksi masa depan (input/output baru, daya gerak, terbang, dll).
  function serializeConnections() {
    const blocks = getBlocks();
    const idx = new Map();
    blocks.forEach((b, i) => idx.set(b.uuid, i));
    const out = [];
    for (const w of wires) {
      const ii = idx.has(w.inputId) ? idx.get(w.inputId) : -1;
      const oi = idx.has(w.outputId) ? idx.get(w.outputId) : -1;
      if (ii < 0 || oi < 0) continue;
      const sig = signals.has(w.inputId)
        ? !!signals.get(w.inputId)
        : (w.from ? effectiveSignal(w.from) : false);
      out.push({ inputIndex: ii, outputIndex: oi, signal: sig, port: w.port || null });
    }
    return out;
  }

  function restoreConnections(entries) {
    resetWires();
    signals.clear();
    lastOutOn.clear();
    const blocks = getBlocks();
    for (const e of (entries || [])) {
      if (!e || typeof e.inputIndex !== 'number' || typeof e.outputIndex !== 'number') continue;
      const inp = blocks[e.inputIndex];
      const out = blocks[e.outputIndex];
      if (!inp || !out) continue;
      const _rec = startWire(inp, out);
      // port Gate ikut tersimpan: undo/redo tidak boleh menukar A/B
      if (_rec && e.port && out.userData && out.userData.isGate) _rec.port = e.port;
      if (typeof e.signal === 'boolean') signals.set(inp.uuid, e.signal);
    }
    // ⚠️ BUG TERUKUR (2026-12-07): refreshOutputs di bawah MEMICU driver dan
    // men-toggle pintu yang baru saja dipulihkan (undo lalu pintu langsung
    // tertutup). State fisik pintu SUDAH dipulihkan oleh snapshot blok
    // (doorAngle/dll) — jadi restore TIDAK boleh mengeksekusi aksi apa pun.
    // FIX: isi lastOutOn dengan status sinyal pulihan SEBELUM refresh, sehingga
    // tidak ada edge palsu (prev === on) → driver tidak terpanggil.
    // ⚠️ bab 326 (laporan pemilik 2026-12-15 "undo lever tidak jadi off, Glue
    //    terjebak dihantam sinyal ON"): `signals` adalah CACHE; keadaan blok
    //    adalah kebenaran. Dulu cache diisi ulang dari entri riwayat lama,
    //    sehingga Lever yang sudah OFF di scene tetap ON di cache.
    //    FIX: setelah blok dipulihkan, buang cache lalu adopsi ulang dari blok.
    for (const blk of blocks) {
      try { adoptSignal(blk); } catch (e) {}
    }
    for (const w of wires) {
      const on = outputOnFor(w.outputId);
      lastOutOn.set(w.outputId, on);
    }
    refreshOutputs();
    return wires.length;
  }

  /** Bersihkan border lama (mesh hasil undo sudah di-dispose) lalu pasang
   *  border baru untuk blok żywe. Mencegah artefak abu-abu/border hantu. */
  function reconcileBlocks() {
    removeBorders();
    if (enabled) refreshBorders();
  }

  return {
    enable, disable, hover, click, toggleSwitch, setSignal, signalOf, isConnectedInput,
    registerOutputDriver, registerInputEdge, update, dispose, resetWires, refreshOutputs,
    selectFromBox, selectRoleFromBox, clearPendingSelection, selectionInfo,
    // bab 325: level NYATA sebuah blok untuk konsumen yang perlu membaca ulang
    // tiap frame (Display). Bukan peta basi: Gate dibaca dari data segarnya.
    getSourceLevel,
    removeWiresOf,
    syncSignalsFromBlocks,
    clearAllBindings, cloneConnections, registerInputStateReader, registerGateVisual,
    settleGates, gatePorts,
    serializeConnections, restoreConnections, reconcileBlocks,
    get enabled() { return enabled; },
    get wireCount() { return wires.length; },
    get selectedInput() { return pending; },
    // untuk pengujian terukur
    __stats: () => ({ enabled, borders: items.size, wires: wires.length, hovered: hovered ? slugOf(hovered) : null }),
  };
}
