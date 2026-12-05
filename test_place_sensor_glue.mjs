// Penjaga SUMBER bab 310: "lem perekat" calcPlacePos di BlockSimulator3D.jsx
// tidak bisa diimpor di Node (di dalam komponen React), padahal BUG "tenggelam
// 1 stud" justru terjadi DI SANA: normal `n` dimutasi (multiplyScalar) lalu
// dipakai rumus Sensor. Tes ini membaca teks sumber dan mengunci tiga aturan:
//   1) n hanya di-transform ke dunia SATU kali,
//   2) n TIDAK boleh dimutasi setelah deklarasinya,
//   3) target Sensor didahulukan sebelum cabang Match Rotation.
// Pemeriksa diuji dulu terhadap cuplikan buggy buatan supaya terbukti RED-capable.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./src/pages/BlockSimulator3D.jsx', import.meta.url), 'utf8');
const a = src.indexOf('const calcPlacePos = (hit) => {');
const b = src.indexOf('threeRef.current.calcPlacePos = calcPlacePos;');
assert.ok(a > 0 && b > a, 'fungsi calcPlacePos harus ditemukan di sumber');

function periksa(fnText) {
  // buang baris komentar supaya penanda yang disebut di komentar tidak dihitung
  const bersih = fnText.split('\n')
    .filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l))
    .join('\n');
  const decl = bersih.indexOf('const n = hit.face.normal.clone();');
  const after = decl >= 0 ? bersih.slice(decl) : '';
  return {
    adaN: decl >= 0,
    transform: after.split('n.transformDirection(').length - 1,
    mutasi: (after.match(/\bn\.(multiplyScalar|multiply|applyQuaternion|applyMatrix4|applyAxisAngle|normalize|negate|divideScalar|set|copy)\(/g) || []).length,
    sensorDulu: after.indexOf('const _sensorTarget = isSensorHitObject(hit.object)') >= 0
      && after.indexOf('const _sensorTarget = isSensorHitObject(hit.object)') < after.indexOf('if (placeMatchRotationRef.current) {'),
  };
}

// ── 0. PEMERIKSA WAJIB BISA GAGAL (cuplikan buggy = kode lama yang menyebabkan bug)
{
  const buggy = `
    const n = hit.face.normal.clone();
    n.transformDirection(hit.object.matrixWorld);
    if (placeMatchRotationRef.current) {
      const placePoint = hit.point.clone().add(n.multiplyScalar(_half));
    } else {
      const _sensorTarget = isSensorHitObject(hit.object);
      if (_sensorTarget) { n.transformDirection(hit.object.matrixWorld); }
      const placePoint = hit.point.clone().add(n.multiplyScalar(_halfNew));
    }`;
  const r = periksa(buggy);
  assert.equal(r.transform, 2, 'cuplikan buggy: transform ganda terdeteksi');
  assert.equal(r.mutasi, 2, 'cuplikan buggy: mutasi n terdeteksi');
  assert.equal(r.sensorDulu, false, 'cuplikan buggy: Sensor tidak didahulukan');
  console.log('PASS pemeriksa terbukti bisa GAGAL pada kode lama (transform=2, mutasi=2)');
}

// ── 1. SUMBER ASLI
{
  const r = periksa(src.slice(a, b));
  assert.equal(r.adaN, true, 'deklarasi n ditemukan');
  assert.equal(r.transform, 1, `n.transformDirection harus TEPAT 1×, ditemukan ${r.transform}`);
  assert.equal(r.mutasi, 0, `n tidak boleh dimutasi, ditemukan ${r.mutasi} pemanggilan mutasi`);
  assert.equal(r.sensorDulu, true, 'target Sensor wajib dihitung SEBELUM cabang Match Rotation');
  console.log('PASS sumber asli: n di-transform 1×, 0 mutasi, Sensor didahulukan');
}

// ── 2. Rumus Sensor yang dipakai pemanggil wajib menormalkan normal (lapis kedua)
{
  const sb = readFileSync(new URL('./src/utils/sensorBehavior.js', import.meta.url), 'utf8');
  const i = sb.indexOf('export function calculateSensorFacePlacement(');
  assert.ok(i > 0, 'calculateSensorFacePlacement ditemukan');
  const body = sb.slice(i, sb.indexOf('\n}', i));
  assert.ok(/Math\.hypot\(/.test(body), 'rumus Sensor wajib menghitung panjang normal');
  assert.ok(/\/ fl/.test(body), 'rumus Sensor wajib membagi normal dengan panjangnya');
  console.log('PASS rumus Sensor menormalkan normal (pertahanan lapis kedua)');
}

console.log('3 PASS, 0 FAIL');
