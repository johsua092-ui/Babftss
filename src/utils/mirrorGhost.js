/**
 * ================================================================
 * mirrorGhost.js — Phase 56 (2026-09-09)
 * ================================================================
 *
 * TUJUAN (klarifikasi user, 2026-09-09):
 * Tool MIRROR = menggandakan seperti CLONE (klik-tahan-geser = block baru
 * mengikuti geseran), TAPI hasilnya adalah BAYANGAN KACA: sisi-sisi block
 * hasil 100% BERLAWANAN arah dari block asal. CLONE = 100% identik tanpa
 * perbedaan. Block yang belum di-rotate memang hasilnya kelihatan sama
 * seperti clone — itu BENAR, karena kubus simetris; "kekuatan asli mirror"
 * baru kelihatan saat block sudah di-rotate (sisi tidak beraturan).
 *
 * MATEMATIKA (terukur probe Node, bukan tebak):
 * Kaca sejati = refleksi = determinant NEGATIF. Rotasi murni apapun
 * bernilai det +1, jadi MENGRUBAH-BALIK ANGKA ROTASI SAJA TIDAK PERNAH
 * menghasilkan kaca (skema lama rot.y=−y, rot.z=−z terbukti det +1 —
 * cuma rotasi biasa). Cara benar (dipakai di sini):
 *   1. rotasi source R di-KONJUGASI terhadap bidang kaca: R' = S·R·S,
 *      S = diag(−1,1,1) (kaca normal sumbu X). Rumus cepatnya pada
 *      matriks rotasi: negasi elemen baris-0 & kolom-0 (kecuali e00).
 *      Terbukti ekuivalen EXACT dengan S·R·S (probe R5) dan menghasilkan
 *      rotasi valid det +1 (probe R1).
 *   2. scale.x ghost = −scale.x source → det total = det(R')·det(S) = −1
 *      = KACA SEJATI (probe R2). Winding triangle terbalik → Three.js
 *      merender sisi dalam; kubus simetris tidak terlihat bedanya, model
 *      GLB asimetris akan tampak terbalik seperti bayangan cermin.
 *   3. Posisi ghost = PERSIS posisi source (seperti clone). User menggeser
 *      lewat gizmo; hasil mirror final ada di tempat digeser. Jalur lama
 *      yang menegasi position.x membuat ghost muncul "di seberang area
 *      build" — salah sasaran (terukur: src.x=3 → ghost muncul di −3).
 *
 * HASIL PENGUKURAN (probe Node + harness Chrome GPU):
 *   yaw 90° → depan source (1,0,0), depan ghost (−1,0,0) = 100% lawan.
 *   yaw 45° → depan ghost = (−x, z) dari source — refleksi murni.
 *   identity → identity (block polos = kelihatan seperti clone, BENAR).
 *
 * Fungsi ini MURNI (tidak menyentuh scene/gizmo) — gampang dites
 * tanpa browser. Pemanggil (BlockSimulator3D.jsx) bertanggung jawab
 * menambahkan ghost ke scene.
 * ================================================================
 */

import * as THREE from 'three';

const _m = new THREE.Matrix4();

/**
 * KONJUGASI REFLEKSI: R' = S·R·S, S = diag(−1,1,1).
 * Negasi baris-0 & kolom-0 matriks rotasi (e00 tetap — negasi 2x).
 * Hasil tetap rotasi valid det +1; digabung scale.x=−1 → kaca det −1.
 * @param {THREE.Quaternion} qOut quaternion hasil (ditulis di sini)
 * @param {THREE.Quaternion} qIn  quaternion rotasi source
 * @returns {THREE.Quaternion} qOut (untuk chaining)
 */
export function mirrorQuaternionX(qOut, qIn) {
  _m.makeRotationFromQuaternion(qIn);
  const e = _m.elements;
  e[1] = -e[1]; e[2] = -e[2]; // kolom 0 (e10, e20)
  e[4] = -e[4]; e[8] = -e[8]; // baris 0 (e01, e02)
  return qOut.setFromRotationMatrix(_m);
}

/**
 * KONJUGASI REFLEKSI UNTUK SUMBU APA PUN (2026-10-03, permintaan user):
 * "saya klik tahan gizmo di x+ maka disitulah garis mirror muncul" →
 * BIDANG CERMIN = tegak lurus SUMBU YANG DIGENGGAM (bukan selalu X).
 *
 * R' = S·R·S dengan S = diag(−1,1,1) utk X, diag(1,−1,1) utk Y,
 * diag(1,1,−1) utk Z. Rumus cepat pada matriks rotasi (kolom-mayor):
 * negasi elemen BARIS ke-a & KOLOM ke-a (kecuali diagonal e[a][a]).
 * Hasil tetap rotasi valid (det +1); digabung scale[axis]=−1 → kaca det −1.
 * @param {THREE.Quaternion} qOut hasil
 * @param {THREE.Quaternion} qIn  rotasi source
 * @param {'x'|'y'|'z'} axis sumbu normal bidang cermin
 */
export function mirrorQuaternionAxis(qOut, qIn, axis) {
  const a = (axis === 'y' || axis === 'z') ? axis : 'x';
  _m.makeRotationFromQuaternion(qIn);
  const e = _m.elements; // COLUMN-MAJOR: (row r, col c) = e[c*4 + r]
  // R' = S·R·S  →  negasi elemen (baris ke-a) DAN (kolom ke-a); diagonal tetap.
  if (a === 'x') {
    e[4] = -e[4]; e[8] = -e[8];   // baris 0: (0,1),(0,2)
    e[1] = -e[1]; e[2] = -e[2];   // kolom 0: (1,0),(2,0)
  } else if (a === 'y') {
    e[1] = -e[1]; e[9] = -e[9];   // baris 1: (1,0),(1,2)
    e[4] = -e[4]; e[6] = -e[6];   // kolom 1: (0,1),(2,1)
  } else {
    e[2] = -e[2]; e[6] = -e[6];   // baris 2: (2,0),(2,1)
    e[8] = -e[8]; e[9] = -e[9];   // kolom 2: (0,2),(1,2)
  }
  return qOut.setFromRotationMatrix(_m);
}

/**
 * Terapkan BAYANGAN KACA untuk SUMBU apa pun (posisi dicerminkan terhadap
 * bidang tegak lurus `axis` yang berada di `planeCoord`).
 * @param {THREE.Mesh} ghost
 * @param {THREE.Mesh|THREE.Object3D} source
 * @param {'x'|'y'|'z'} axis
 * @param {number} planeCoord koordinat bidang cermin pada sumbu itu
 */
/**
 * ── FIX bab 167 (2026-10-11, laporan user): "geser gizmo ke kiri dia kanan" ──
 * AKAR TERUKUR: representasi cermin via scale NEGATIF membuat TransformControls
 * salah arah — orientasi gizmo diambil dari matrixWorld.decompose(), dan
 * decompose MEMBUANG tanda negatif. Hasil ukur: sisi objek +X → [−1,0,0] dunia,
 * tapi panah gizmo +X → [+1,0,0] dunia (dot = −1) → geser kiri jadi kanan.
 *
 * FIX: BAKE cermin ke GEOMETRI (flip koordinat sumbu cermin + balik urutan
 * winding supaya wajah tidak menghadap dalam / J24), lalu skala dikembalikan
 * POSITIF. Hasil render IDENTIK cermin sejati, tapi objek jadi objek biasa →
 * gizmo, snap, rotate, scale semua berperilaku normal.
 *
 * ⚠️ Geometri WAJIB di-CLONE dulu (bisa dipakai bersama blok lain / cache).
 * ⚠️ ANAK MESH (tutup/pintu) TIDAK diubah: menurut aljabar refleksi, anak sudah
 *    ikut tercermin lewat konjugasi quaternion induk — mengubahnya = dobel cermin.
 */
const _AXI = { x: 0, y: 1, z: 2 };

// ══════════════════════════════════════════════════════════════════════════
// BAB 300 (laporan pemilik 2026-12-02): "mau mirror kok kayak clone"
// ══════════════════════════════════════════════════════════════════════════
// AKAR TERUKUR: pemilih sumbu lama (`mirrorAxisFromQuat`) SELALU memilih sumbu
// arah-hadap. Untuk NSI yang SIMETRIS pada sumbu itu, refleksi menghasilkan
// bentuk IDENTIK → user melihat "clone", bukan cermin.
//   switch : asimetri x 0,9756 · y 0,5733 · **z 0,0000**
//   lever  : asimetri x 2,8567 · y 2,8567 · **z 0,0000**
//   big_switch: asimetri x 0,0000 · y 0,6250 · z 1,0400
// ATURAN BARU: sumbu pilihan dipertahankan HANYA bila blok benar-benar
// asimetris pada sumbu itu (≥ 50% asimetri maksimum). Bila tidak, pakai sumbu
// paling asimetris → cermin DIJAMIN terlihat. Blok yang simetris total pada
// semua sumbu (kubus/mistar) tetap memakai sumbu pilihan (cermin memang tak
// bisa dibedakan — itu sifat bentuknya, bukan bug).
const _asymCache = new WeakMap();

/**
 * ASIMETRI bentuk pada sumbu x dan z DUNIA, diukur relatif PUSAT blok.
 * Ruang ini yang benar (terbukti dari uji): `applyMirrorGlassAxis` memakai
 * konjugasi R' = S·R·S, sehingga cermin akhir terjadi pada sumbu DUNIA —
 * bukan sumbu lokal geometri. Bukti terukur: switch yaw 90° dicerminkan pada
 * x lokal menghasilkan perpindahan 0,0000 (karena x dunia = z lokal, dan
 * switch simetris pada z lokal), sedangkan pengukuran dunia memilih z dan
 * menghasilkan 0,2818.
 * Titik dikurangi pusat blok supaya posisi blok di scene tidak dianggap
 * asimetri.
 * Sumbu y SENGAJA tidak pernah dipilih: cermin vertikal membalik objek
 * telentang, bukan "cermin" yang dimaksud pemilik.
 */
export function localAsymmetry(mesh) {
  if (!mesh) return { x: 0, z: 0 };
  // Cache harus ikut ORIENTASI: hasil ukur bergantung rotasi blok.
  const q = mesh.quaternion;
  const sig = [q.x, q.y, q.z, q.w, mesh.scale.x, mesh.scale.y, mesh.scale.z]
    .map((v) => Math.round((v || 0) * 1e4)).join(',');
  const cached = _asymCache.get(mesh);
  if (cached && cached.sig === sig) return cached.res;
  const res = { x: 0, z: 0 };
  try {
    mesh.updateMatrixWorld(true);
    const pusat = new THREE.Vector3();
    mesh.getWorldPosition(pusat);
    const pts = [];
    const v = new THREE.Vector3();
    mesh.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).sub(pusat);
        pts.push(v.x, v.y, v.z);
      }
    });
    const n = pts.length / 3;
    if (!n) { _asymCache.set(mesh, { sig, res }); return res; }
    // HASH GRID: toleransi 0,02 unit (galat pembulatan rotasi jauh di bawahnya).
    const CELL = 0.02;
    const ck = (x, y, z) => Math.round(x / CELL) + '|' + Math.round(y / CELL) + '|' + Math.round(z / CELL);
    const grid = new Map();
    for (let i = 0; i < n; i++) {
      const k = ck(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
      let arr = grid.get(k);
      if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(i);
    }
    const tol2 = 0.0004;   // 0,02²
    const names = ['x', 'z'];
    const axes = [0, 2];
    for (let a = 0; a < 2; a++) {
      const ai = axes[a];
      let maks = 0;
      for (let i = 0; i < n; i++) {
        const q = [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]];
        q[ai] = -q[ai];
        let ketemu = false;
        const cx = Math.round(q[0] / CELL), cy = Math.round(q[1] / CELL), cz = Math.round(q[2] / CELL);
        for (let dx = -1; dx <= 1 && !ketemu; dx++) {
          for (let dy = -1; dy <= 1 && !ketemu; dy++) {
            for (let dz = -1; dz <= 1 && !ketemu; dz++) {
              const arr = grid.get((cx + dx) + '|' + (cy + dy) + '|' + (cz + dz));
              if (!arr) continue;
              for (let j = 0; j < arr.length; j++) {
                const k2 = arr[j];
                const ex = pts[k2 * 3] - q[0], ey = pts[k2 * 3 + 1] - q[1], ez = pts[k2 * 3 + 2] - q[2];
                if (ex * ex + ey * ey + ez * ez <= tol2) { ketemu = true; break; }
              }
            }
          }
        }
        if (!ketemu) {
          const d = Math.abs(2 * q[ai]);
          if (d > maks) maks = d;
        }
      }
      res[names[a]] = Math.round(maks * 1e4) / 1e4;
    }
  } catch (e) { /* jangan gagalkan jalur mirror */ }
  _asymCache.set(mesh, { sig, res });
  return res;
}

/**
 * Pilih sumbu cermin yang PASTI mengubah bentuk. `prefer` = usulan lama
 * (sumbu arah hadap). Bila sumbu itu simetris (< 50% asimetri maksimum),
 * ganti ke sumbu horizontal yang paling asimetris.
 */
export function pickVisibleMirrorAxis(mesh, prefer) {
  const a = localAsymmetry(mesh);
  const maks = Math.max(a.x, a.z);
  const p = (prefer === 'x' || prefer === 'z') ? prefer : 'z';
  if (!(maks > 0.02)) return p;              // bentuk simetris total → cermin tak bisa dibedakan
  if (a[p] >= 0.5 * maks) return p;          // pilihan lama sudah terlihat
  return (a.x >= a.z) ? 'x' : 'z';
}

// Hook sinkronisasi state NSI setelah bake (didaftarkan app; modul NSI tidak
// diimpor dari sini supaya tidak ada impor melingkar).
let _bakeHook = null;
export function setMirrorBakeHook(fn) {
  _bakeHook = (typeof fn === 'function') ? fn : null;
}

export function flipGeometryAlongAxis(geo, axis) {
  const ai = _AXI[axis] !== undefined ? _AXI[axis] : 0;
  try {
    const pos = geo.attributes && geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) pos.setComponent(i, ai, -pos.getComponent(i, ai));
      pos.needsUpdate = true;
    }
    const nor = geo.attributes && geo.attributes.normal;
    if (nor) {
      for (let i = 0; i < nor.count; i++) nor.setComponent(i, ai, -nor.getComponent(i, ai));
      nor.needsUpdate = true;
    }
    const idx = geo.index;
    if (idx) {
      for (let t = 0; t + 2 < idx.count; t += 3) {
        const b = idx.getX(t + 1);
        idx.setX(t + 1, idx.getX(t + 2));
        idx.setX(t + 2, b);
      }
      idx.needsUpdate = true;
    } else {
      // ── FIX bab 167b (TERUKUR): geometri NSI = NON-INDEXED (chest 3108 vtx,
      //    small_treasure 792/2232 vtx). Tanpa cabang ini, winding TIDAK dibalik
      //    → wajah menghadap DALAM → objek terlihat TRANSPARAN/tembus pandang.
      //    Cara: tukar vertex ke-2 & ke-3 tiap segitiga (i+1 <-> i+2).
      const _swap = (attr) => {
        if (!attr) return;
        for (let i = 0; i + 2 < attr.count; i += 3) {
          for (let c = 0; c < attr.itemSize; c++) {
            const a = attr.getComponent(i + 1, c);
            attr.setComponent(i + 1, c, attr.getComponent(i + 2, c));
            attr.setComponent(i + 2, c, a);
          }
        }
        attr.needsUpdate = true;
      };
      _swap(pos);
      _swap(nor);
      _swap(geo.attributes && geo.attributes.uv);
    }
    if (geo.computeBoundingBox) geo.computeBoundingBox();
    if (geo.computeBoundingSphere) geo.computeBoundingSphere();
  } catch (e) { /* jangan gagalkan jalur mirror */ }
  return geo;
}

export function bakeMirrorIntoGeometry(mesh, axis) {
  if (!mesh || !mesh.geometry) return mesh;
  try {
    const ai = _AXI[axis] !== undefined ? _AXI[axis] : 0;
    // 1) ROOT: bake cermin ke GEOMETRI → skala tetap POSITIF → gizmo tidak
    //    lagi terbalik arah (FIX bab 167 "geser kiri dia kanan").
    mesh.geometry = mesh.geometry.clone();
    flipGeometryAlongAxis(mesh.geometry, axis);
    mesh.scale[axis] = Math.abs(mesh.scale[axis]);
    // 2) ANAK MESH (tutup/pintu/aura): sebelumnya ikut tercermin karena skala
    //    negatif INDUK. Karena induk kini positif, anak harus dicerminkan
    //    SENDIRI: T_anak' = S · T_anak  →  posisi & GEOMETRI di-flip pada sumbu
    //    cermin, rotasi DIKONJUGASI (S·R·S), skala tetap POSITIF.
    //    ⚠️ Terukur (uji K5, 2026-10-11): tanpa langkah ini anak bergeser
    //       simpangan 1.1 (tutup "hilang"/meleset).
    mesh.children.forEach((ch) => {
      if (!ch || !ch.position) return;
      // ── bab 223 ronde 2 (laporan user): PLANE TEKS SIGN = "SIGN BERBALIK
      // ARAH, TULISAN TETAP TERBACA" ──
      // Sumbu cermin Sign = arah hadap (biasanya z lokal) → teks WAJIB pindah
      // ke sisi seberang (posisi axis di-negasi) dan menghadap arah barunya
      // (rot.y += PI untuk axis z) supaya tulisan tetap terbaca NORMAL dari
      // arah hadap barunya — bukan dibalik seperti cermin.
      // (Flip geometri/kutungan pada plane tetap DILARANG — itu yang membuat
      //  tulisan seperti terbaca di kaca.)
      if (ch.userData && ch.userData.isSignTextPlane) {
        try {
          if (axis === 'z') {
            ch.position.setComponent(2, -ch.position.getComponent(2));
            ch.rotation.y += Math.PI;
          } else {
            // axis bukan sumbu hadap teks: biarkan plane (tulisan tetap depan)
            ch.position.setComponent(ai, -ch.position.getComponent(ai));
          }
        } catch (e) { /* jangan gagalkan jalur mirror */ }
        return;
      }
      try {
        ch.position.setComponent(ai, -ch.position.getComponent(ai));
        mirrorQuaternionAxis(ch.quaternion, ch.quaternion, axis);
        if (ch.geometry) {
          ch.geometry = ch.geometry.clone();
          flipGeometryAlongAxis(ch.geometry, axis);
        }
      } catch (e) { /* jangan gagalkan jalur mirror */ }
    });

    // ── FIX bab 176 (2026-10-11): TUTUP TREASURE "KEBALIK" saat dibuka lalu
    //    di-mirror/clone. AKAR TERUKUR (uji176d): konjugasi quaternion anak di
    //    atas mengubah Rx(θ) → Rx(−θ), TAPI `userData.st.angle` (yang ditulis
    //    ulang oleh loop animasi tiap frame) masih bernilai +θ → tutup berputar
    //    ke arah TERBALIK (terukur beda 123.9°). Treasure TERTUTUP (θ=0) aman —
    //    itulah sebabnya bug hanya muncul saat treasure sudah DIBUKA.
    //    SOLUSI: selaraskan st.angle/st.target ke sudut EFEKTIF tutup (turunan
    //    dari quaternion hasil bake). Otomatis benar utk semua sumbu & tanda.
    //    Ditempatkan DI SINI supaya SEMUA jalur (klik/auto/switch/multi) ikut.
    try {
      const _ud = mesh.userData;
      if (_ud && _ud.st) {
        let _lid = null;
        for (let _k = 0; _k < mesh.children.length; _k++) {
          const _c = mesh.children[_k];
          if (_c && _c.userData && _c.userData.isStLid) { _lid = _c; break; }
        }
        if (_lid) {
          const _e = new THREE.Euler().setFromQuaternion(_lid.quaternion, 'XYZ');
          _ud.st.angle = _e.x;
          _ud.st.target = _e.x;
          _ud.st.applied = undefined;   // paksa loop menulis ulang
          _lid.rotation.x = _e.x;       // konsisten dgn geometri hasil bake
          // ── FIX bab 177 (2026-10-11, laporan user): "buka lagi → tutup TEMBUS
          //    ke dalam badan". AKAR TERUKUR (uji177b): sudut BUKA peti hasil
          //    mirror BERLAWANAN TANDA (+2.06). Handler klik memakai `st.openAngle`;
          //    di sini kita cerminkan openAngle dgn KONJUGASI YANG SAMA (eksak,
          //    benar utk sumbu apa pun & tanda apa pun) supaya klik-buka berikutnya
          //    memakai sudut yang benar.
          if (typeof _ud.st.openAngle !== 'number') _ud.st.openAngle = _ud.st.angle || 0;
          const _qOpen = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(1, 0, 0), _ud.st.openAngle);
          mirrorQuaternionAxis(_qOpen, _qOpen, axis);
          _ud.st.openAngle = new THREE.Euler().setFromQuaternion(_qOpen, 'XYZ').x;
        }
      }
    } catch (e) { /* jangan gagalkan jalur mirror */ }
    // ── BAB 300: sinkronkan state NSI ke bentuk HASIL BAKE ──
    // AKAR TERUKUR: setelah bake, `paddle.rotation.z` = −0,5236 tetapi
    // `userData.sw.angle` masih +0,5236 → loop `stepSwitch()` menulis balik
    // sudut lama → cermin HILANG dalam beberapa frame (bbox switch bergeser
    // −0,2044..0,2866 → −0,4231..0,0679; lever kembali PERSIS ke bbox asli).
    // Hook ini menurunkan ulang state dari transform anak yang SUDAH di-bake,
    // jadi benar untuk sumbu apa pun dan untuk NSI masa depan yang mendaftar.
    try { if (_bakeHook) _bakeHook(mesh, axis); } catch (e) { /* jangan gagalkan */ }
  } catch (e) { /* jangan gagalkan jalur mirror */ }
  return mesh;
}

export function applyMirrorGlassAxis(ghost, source, axis, planeCoord) {
  if (!ghost || !source) return ghost;
  try {
    const a = (axis === 'y' || axis === 'z') ? axis : 'x';
    ghost.position.copy(source.position);
    // cerminkan KOORDINAT pada sumbu cermin
    if (typeof planeCoord === 'number' && isFinite(planeCoord)) {
      ghost.position[a] = 2 * planeCoord - source.position[a];
    }
    mirrorQuaternionAxis(ghost.quaternion, source.quaternion, a);
    ghost.scale.copy(source.scale);
    ghost.scale[a] = -ghost.scale[a]; // refleksi sejati det −1
    // ⚠️ FIX bab 167c: JANGAN bake di sini — anak mesh (tutup/aura) ditambahkan
    //    OLEH PEMANGGIL setelah fungsi ini. Bake WAJIB dipanggil PALING AKHIR
    //    (setelah semua anak terpasang) supaya anak ikut tercermin. Lihat
    //    bakeMirrorIntoGeometry() + pemanggilannya di BlockSimulator3D.jsx.
  } catch (e) {
    // Jangan pernah crash jalur klik — ghost tetap berdiri meski gagal flip
  }
  return ghost;
}

/**
 * Terapkan BAYANGAN KACA lengkap ke mesh ghost.
 * - rotation  = konjugasi refleksi dari source (kaca normal sumbu X)
 * - scale.x   = −scale.x source (dipertahankan beserta scale y/z)
 * - position  = PERSIS source (ghost mulai menumpuk source, seperti clone;
 *               user menggeser via gizmo → hasil mirror di posisi digeser)
 * Idempoten aman: dipanggil pada ghost baru hasil clone geometry.
 * @param {THREE.Mesh} ghost mesh ghost yang akan jadi bayangan kaca
 * @param {THREE.Mesh|THREE.Object3D} source block asal
 * @returns {THREE.Mesh} ghost (untuk chaining)
 */
export function applyMirrorGlass(ghost, source) {
  if (!ghost || !source) return ghost;
  try {
    ghost.position.copy(source.position);
    mirrorQuaternionX(ghost.quaternion, source.quaternion);
    ghost.scale.copy(source.scale);
    ghost.scale.x = -ghost.scale.x; // refleksi sejati det −1
    // ⚠️ bake dipanggil PEMANGGIL paling akhir (lihat catatan applyMirrorGlassAxis).
  } catch (e) {
    // Jangan pernah crash jalur klik — ghost tetap berdiri meski gagal flip
  }
  return ghost;
}
