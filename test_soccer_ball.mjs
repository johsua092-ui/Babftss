// Regresi NSI L3 #5 Soccer Ball (perintah pemilik 2026-12-15):
// tendang -> LOMPAT, MEMANTUL, MENGGELINDING, lalu BERHENTI SENDIRI;
// HANYA di mode avatar (mode kamera DITOLAK).
const THREE = await import('./node_modules/three/build/three.module.js');
const S = await import('./src/utils/nsiSoccerBall.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const buat = () => {
  const m = new THREE.Mesh(S.makeSoccerGeometry(THREE), S.makeSoccerMaterials(THREE));
  m.position.set(0, S.SOCCER_R, 0);
  m.userData = { blockSlug: S.NSI_SOCCER_SLUG, anchored: true };
  S.attachSoccerBall(THREE, m);
  return m;
};

// 0) SHADER WAJIB VALID. Jebakan nyata (2026-12-15): bola tidak terlihat sama
//    sekali karena uniform (uInvPent/uInvHeks) dipakai di fragment shader tanpa
//    dideklarasikan -> "Fragment shader is not compiled". Test fisika TIDAK
//    menangkapnya. Di sini shader diperiksa secara statis:
//    setiap identifier uniform yang dipakai harus ada di uniforms DAN dideklarasikan.
{
  const mat = S.makeSoccerMaterials(THREE);
  const fs = mat.fragmentShader, vs = mat.vertexShader;
  const kunci = Object.keys(mat.uniforms);
  const kurangDiUniform = [...new Set([...fs.matchAll(/\bu[A-Z][A-Za-z0-9]*/g)].map((m) => m[0]))]
    .filter((u) => !kunci.includes(u));
  ok(kurangDiUniform.length === 0, 'shader memakai uniform yang tidak ada di uniforms: ' + kurangDiUniform);
  const deklarasi = new Set([...fs.matchAll(/\buniform\s+\w+\s+([^;]+);/g)]
    .flatMap((m) => m[1].split(',').map((s) => s.trim().replace(/\[\s*\d+\s*\]/g, ''))));
  const dipakaiFs = [...new Set([...fs.matchAll(/\bu[A-Z][A-Za-z0-9]*/g)].map((m) => m[0]))];
  const takDideklarasi = dipakaiFs.filter((u) => !deklarasi.has(u));
  ok(takDideklarasi.length === 0, 'fragment shader memakai uniform tanpa DEKLARASI: ' + takDideklarasi);
  ok(/vec4\s+gl_FragColor/.test(fs) || /gl_FragColor/.test(fs), 'fragment shader menulis gl_FragColor');
  ok(/gl_Position/.test(vs), 'vertex shader menulis gl_Position');
}

// 1) MODE KAMERA: tendang DITOLAK
{
  const m = buat();
  const r = S.tendangBola(THREE, m, false);
  ok(r === false, 'mode kamera: tendang ditolak');
  ok(S.soccerAktif(m) === false, 'mode kamera: bola tidak bergerak');
  ok(!m.userData.sb || !m.userData.sb.aktif, 'mode kamera: state tidak aktif');
}

// 2) MODE AVATAR: tendang -> lompat, memantul, gelinding, BERHENTI
{
  const m = buat();
  const r = S.tendangBola(THREE, m, true, { x: 0, z: 1 });
  ok(r === true, 'mode avatar: tendang diterima');
  let yMaks = m.position.y, zAwal = m.position.z, masihGerak = true, frame = 0;
  const jejakY = [];
  while (masihGerak && frame < 60 * 30) {
    masihGerak = S.stepSoccerBall(THREE, m, 1 / 60);
    yMaks = Math.max(yMaks, m.position.y);
    jejakY.push(m.position.y);
    frame++;
  }
  ok(yMaks > S.SOCCER_R + 0.5, 'bola LOMPAT (y maks ' + yMaks.toFixed(2) + ' > ' + S.SOCCER_R + ')');
  // memantul = y pernah naik lagi setelah turun
  let turun = false, naikLagi = false;
  for (let i = 1; i < jejakY.length; i++) {
    if (jejakY[i] < jejakY[i - 1] - 1e-4) turun = true;
    else if (turun && jejakY[i] > jejakY[i - 1] + 1e-4) naikLagi = true;
  }
  ok(naikLagi, 'bola MEMANTUL (pernah naik lagi setelah turun)');
  ok(m.position.z > zAwal + 1, 'bola MENGGELINDING maju (z ' + m.position.z.toFixed(2) + ')');
  ok(!masihGerak, 'bola BERHENTI SENDIRI setelah ' + (frame / 60).toFixed(1) + ' detik');
  ok(frame < 60 * 30, 'berhenti dalam batas waktu');
  ok(Math.abs(m.position.y - S.SOCCER_R) < 1e-2, 'berhenti di tanah');
}

// 3) arah tendang mengikuti arah hadap
{
  const m = buat();
  S.tendangBola(THREE, m, true, { x: 1, z: 0 });
  for (let i = 0; i < 120; i++) S.stepSoccerBall(THREE, m, 1 / 60);
  ok(m.position.x > 0.5, 'arah tendang mengikuti hadap (+x)');
}

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
