export function shouldSensorBlockFall(block, motion) {
  return !!block && !!block.userData
    && (block.userData.isSensor
      ? block.userData.anchored === false || block.userData.noCollision === true
      : block.userData.anchored === false)
    && !!motion && motion.falling === true;
}

export function shouldSensorMoveSelf(block, motion) {
  return !!block && !!block.userData && block.userData.isSensor === true
    && (block.userData.anchored === false || block.userData.noCollision === true)
    && !!motion && motion.moving === true;
}

export function updateSensorBlockFallState(block, motion, fallingIds) {
  if (shouldSensorBlockFall(block, motion)) fallingIds.add(block.uuid);
}

export function isSensorHitObject(object) {
  if (!object) return false;
  for (let node = object; node; node = node.parent) {
    if (node.userData && (node.userData.isSensor || node.userData.isSensorGlass)) return true;
  }
  return false;
}

/** Teruskan status Sensor ke sistem BINDING sebagai INPUT eksplisit.
 *  ⚠️ WAJIB (bab 305c): `binding.effectiveSignal` memprioritaskan cache
 *  `signals` yang diisi `adoptSignal` saat kabel disambung — saat itu Sensor
 *  masih MERAH (false). Memanggil `refreshOutputs()` saja membaca cache basi →
 *  OUTPUT tidak pernah menyala walau Sensor sudah hijau. Switch/Lever aman
 *  karena memanggil `setSignal`; Sensor sekarang WAJIB sama. */
export function syncSensorBinding(binding, block, on) {
  if (!binding || typeof binding.setSignal !== 'function' || !block) return false;
  binding.setSignal(block, !!on);
  return true;
}

export function calculateTopFacePlacement(placePoint, faceNormal, targetPosition, placeSnapUnit) {
  const snapRelative = (value, source) => placeSnapUnit > 0
    ? source + Math.round((value - source) / placeSnapUnit) * placeSnapUnit
    : value;
  // ⚠️ ATURAN MUTLAK (bab 305): sumbu NORMAL TIDAK BOLEH di-snap.
  // Snap pada sumbu normal menghancurkan posisi flush — terukur pada muka
  // SAMPING Sensor: offset jadi 0,527 unit padahal harus 0,5 (tenggelam ~1 stud
  // dari sudut pandang permukaan). Sumbu tangensial tetap snap ke grid sumber.
  const ax = (Math.abs(faceNormal.x) >= Math.abs(faceNormal.y)
      && Math.abs(faceNormal.x) >= Math.abs(faceNormal.z))
    ? 'x' : (Math.abs(faceNormal.y) >= Math.abs(faceNormal.z) ? 'y' : 'z');
  const out = { x: placePoint.x, y: placePoint.y, z: placePoint.z };
  for (const k of ['x', 'y', 'z']) {
    if (k === ax) continue;
    out[k] = snapRelative(placePoint[k], targetPosition[k]);
  }
  return out;
}

/** Penempatan block menempel di MUKA LUAR kubus Sensor (bukan panel kaca).
 *  ⚠️ AKAR "sedikit tenggelam" (bab 307, terukur): panel kaca berada di
 *  ±0,483 (bab 308: rangka 4%) sedangkan muka luar kubus di ±0,5. Menempel
 *  pada titik hit kaca membuat block masuk 0,017 unit ke dalam rangka
 *  (sebelumnya 0,026 saat rangka masih 6%). Terukur pada muka atas DAN samping.
 *  Rumus: posisi = pusat Sensor + normal × (0,5×skala sumbu + setengah block).
 *  Sumbu tangensial tetap di-snap ke grid pusat Sensor (perilaku lama).
 *
 *  ⚠️ bab 310 — AKAR "tenggelam 1 STUD" di app nyata (terukur lewat pointer
 *  sungguhan): pemanggil memutasi normal dengan `n.multiplyScalar(0,5)`
 *  sebelum memanggil fungsi ini, sehingga normal bukan lagi vektor satuan.
 *  Offset dari pusat Sensor jadi 0,5 (harus 1,0) → pusat block TEPAT di muka
 *  atas Sensor → setengah block (1 stud) masuk ke dalam. Pertahanan dua lapis:
 *  (1) normal WAJIB dinormalkan di sini, (2) pemanggil dilarang memutasi n. */
export function calculateSensorFacePlacement(hitPoint, faceNormal, newBlockHalfHeight, sensorWorldPosition, sensorWorldScale, placeSnapUnit, scaleAlongNormal) {
  const fl = Math.hypot(faceNormal.x, faceNormal.y, faceNormal.z) || 1;
  const u = { x: faceNormal.x / fl, y: faceNormal.y / fl, z: faceNormal.z / fl };
  const ax = (Math.abs(u.x) >= Math.abs(u.y) && Math.abs(u.x) >= Math.abs(u.z))
    ? 'x' : (Math.abs(u.y) >= Math.abs(u.z) ? 'y' : 'z');
  const base = sensorWorldPosition || { x: 0, y: 0, z: 0 };
  const sc = Math.abs((typeof scaleAlongNormal === 'number' && scaleAlongNormal)
    || (sensorWorldScale && sensorWorldScale[ax]) || 1);
  const outerHalf = 0.5 * sc;
  const out = { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z };
  out[ax] = (base[ax] || 0) + u[ax] * (outerHalf + newBlockHalfHeight);
  const snapRelative = (value, source) => (placeSnapUnit > 0
    ? source + Math.round((value - source) / placeSnapUnit) * placeSnapUnit
    : value);
  for (const k of ['x', 'y', 'z']) {
    if (k === ax) continue;
    out[k] = snapRelative(hitPoint[k], base[k] || 0);
  }
  return out;
}

/** Hanya block UNANCHOR yang boleh menyalakan Sensor.
 *  ATURAN PEMILIK (2026-12-04): "block yang anchor di dalam area sensor block
 *  tidak akan menjadi hijau". Status anchor bawaan = true, jadi nilai undefined
 *  juga dianggap anchor. */
export function sensorLatchEligible(block) {
  if (!block || !block.userData) return false;
  return block.userData.anchored === false;
}

/** Sumber tunggal keputusan pemicu untuk satu overlap Sensor.
 *  Block biasa: harus unanchored, baru masuk dari luar, dan benar-benar jatuh.
 *  Self-penetration: hanya bila Sensor sendiri jatuh DAN objek overlap unanchored.
 *  `selfHit` adalah kondisi frame saat ini, bukan latch yang boleh menempel.
 */
export function sensorActivationState({ anchored, entered, falling, selfHit, overlapping, wasInside } = {}) {
  if (overlapping !== true || anchored !== false) return false;
  // Unanchor saat block sudah berada di dalam = transisi baru yang sah;
  // tidak perlu spawn ulang atau menunggu keluar/masuk lagi.
  const jatuhMasuk = falling === true && (entered === true || wasInside === true);
  // Pengecualian BAB 305: Sensor sendiri collision-off jatuh menembus object.
  return jatuhMasuk || selfHit === true;
}

/** Update latch per UUID: eligibility berlaku saat memulai, bukan saat mempertahankan.
 *  Hit yang sudah sah bertahan saat anchor berubah; hit dibuang hanya saat keluar
 *  atau objek tidak lagi overlap. */
export function updateSensorTriggerLatch(hits, uuid, input = {}) {
  if (!(hits instanceof Set) || !uuid) return false;
  if (input.overlapping !== true) { hits.delete(uuid); return false; }
  if (hits.has(uuid)) return true;
  if (sensorActivationState(input)) { hits.add(uuid); return true; }
  return false;
}

/** Perubahan fisik Sensor (scale/rebuild) memutus semua trigger lama dan reset OFF. */
export function resetSensorTriggerState(hits, sensorState) {
  if (hits && typeof hits.clear === 'function') hits.clear();
  if (sensorState) {
    sensorState.on = false;
    sensorState.selfHit = false;
    if (sensorState.prevInside && typeof sensorState.prevInside.clear === 'function') sensorState.prevInside.clear();
  }
  return true;
}

export function calculateSensorTopPlacement(hitPoint, faceNormal, newBlockHalfHeight, targetPosition, placeSnapUnit) {
  const placePoint = hitPoint.clone().addScaledVector(faceNormal, newBlockHalfHeight);
  return calculateTopFacePlacement(placePoint, faceNormal, targetPosition, placeSnapUnit);
}
