// Uji geometri Gate: bbox, pusat, NaN, winding, variasi mode.
const THREE = await import('./node_modules/three/build/three.module.js');
const G = await import('./src/utils/nsiGate.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) { pass++; } else { fail++; console.log('FAIL:', msg); } };

ok(JSON.stringify(G.NSI_GT_SIZE) === '[0.5,0.375,0.5]', 'NSI_GT_SIZE = [0.5,0.375,0.5]');

for (const mode of [{op:'AND',not:false},{op:'OR',not:false},{op:'XOR',not:false},
                    {op:'AND',not:true},{op:'OR',not:true},{op:'XOR',not:true}]) {
  for (const on of [false, true]) {
    const g = G.makeGateGeometry(THREE, mode, on);
    g.computeBoundingBox();
    const s = new THREE.Vector3(); g.boundingBox.getSize(s);
    const c = new THREE.Vector3(); g.boundingBox.getCenter(c);
    const tag = mode.op + (mode.not ? '+NOT' : '') + (on ? ' ON' : ' OFF');
    ok(Math.abs(s.x - 0.5) < 1e-6, tag + ' bbox X 0.5 (dapat ' + s.x.toFixed(4) + ')');
    ok(Math.abs(s.y - 0.375) < 1e-6, tag + ' bbox Y 0.375 (dapat ' + s.y.toFixed(4) + ')');
    ok(Math.abs(s.z - 0.5) < 1e-6, tag + ' bbox Z 0.5 (dapat ' + s.z.toFixed(4) + ')');
    ok(Math.abs(c.x) < 1e-6 && Math.abs(c.y) < 1e-6 && Math.abs(c.z) < 1e-6,
       tag + ' center [0,0,0] (dapat ' + c.toArray().map(v=>v.toFixed(3)) + ')');
    const p = g.getAttribute('position');
    let nan = 0;
    for (let i = 0; i < p.count * 3; i++) if (!isFinite(p.array[i])) nan++;
    ok(nan === 0, tag + ' NaN 0 (dapat ' + nan + ')');
    ok(!!g.getAttribute('color'), tag + ' punya atribut color');
  }
}

// top geometry (anak mesh)
for (const mode of [{op:'AND',not:false},{op:'OR',not:true},{op:'XOR',not:false}]) {
  const g = G.makeGateTopGeometry(THREE, mode.op, mode.not, true);
  g.computeBoundingBox();
  ok(g.boundingBox.max.y > 0.1875 - 1e-6, 'top ' + mode.op + ' menutup puncak cap (y=' + g.boundingBox.max.y.toFixed(3) + ')');
  ok(g.boundingBox.max.y < 0.21, 'top ' + mode.op + ' tidak melebihi bbox (y=' + g.boundingBox.max.y.toFixed(3) + ')');
}

// logika evaluasi
ok(G.evalGate('AND', false, true, true) === true, 'AND 1 1 = 1');
ok(G.evalGate('AND', false, true, false) === false, 'AND 1 0 = 0');
ok(G.evalGate('OR', false, false, false) === false, 'OR 0 0 = 0');
ok(G.evalGate('XOR', false, true, false) === true, 'XOR 1 0 = 1');
ok(G.evalGate('XOR', false, true, true) === false, 'XOR 1 1 = 0');
ok(G.evalGate('OR', true, false, false) === true, 'OR+NOT 0 0 = 1 (NOT sumber sah)');
ok(G.evalGate('AND', true, false, false) === true, 'AND+NOT 0 0 = 1');
// ── ATURAN PEMILIK: input tunggal (n<=1) = BUFFER untuk SEMUA op ──
for (const op of ['AND', 'OR', 'XOR']) {
  ok(G.evalGate(op, false, true, false, 1) === true, op + ' 1 input masuk=1 -> keluar 1 (buffer)');
  ok(G.evalGate(op, false, false, false, 1) === false, op + ' 1 input masuk=0 -> keluar 0 (buffer)');
  ok(G.evalGate(op, false, true, false, 0) === true, op + ' 0 input (A saja) = buffer');
}
ok(G.evalGate('AND', false, true, false, 2) === false, 'AND 2 input tetap 1 AND 0 = 0 (bukan buffer)');
ok(G.evalGate('AND', false, true, true, 2) === true, 'AND 2 input 1 1 = 1');
ok(G.evalGate('AND', true, true, false, 1) === false, 'AND+NOT 1 input: buffer 1 lalu NOT = 0');
ok(G.evalGate('AND', false, true, true) === true, 'tanpa n = aturan gerbang lama (kompatibel)');

// ── PART MASK: hanya cap (casing biru) yang paint-able ──
{
  const g = G.makeGateHousingGeometry(THREE);
  const pm = g.getAttribute('partMask');
  ok(!!pm, 'housing punya atribut partMask');
  let cap = 0, lain = 0;
  const pos = g.getAttribute('position');
  for (let i = 0; i < pm.count; i++) {
    if (pm.getX(i) === 1) { cap++; ok(pos.getY(i) > -0.05, 'vertex cap paint-able ada di atas (y=' + pos.getY(i).toFixed(3) + ')'); }
    else lain++;
  }
  ok(cap > 0 && lain > 0, 'mask campuran (cap ' + cap + ' vertex, lain ' + lain + ')');
}

// ── PAINT: hanya muka cap berubah; geometri cache tidak tercemar ──
{
  const blok = { userData: {}, geometry: G.makeGateHousingGeometry(THREE) };
  const sebelum = blok.geometry.clone();
  const berubah = G.paintGate(THREE, blok, '#ff0000');
  ok(berubah === true, 'paintGate melaporkan ada yang tercat');
  const c0 = sebelum.getAttribute('color'), c1 = blok.geometry.getAttribute('color');
  const m0 = sebelum.getAttribute('partMask');
  let capBerubah = 0, lainBerubah = 0;
  for (let i = 0; i < c0.count; i++) {
    const beda = Math.abs(c0.getX(i) - c1.getX(i)) + Math.abs(c0.getY(i) - c1.getY(i)) + Math.abs(c0.getZ(i) - c1.getZ(i)) > 1e-6;
    if (!beda) continue;
    if (m0.getX(i) === 1) capBerubah++; else lainBerubah++;
  }
  ok(capBerubah > 0, 'vertex cap berubah warna (' + capBerubah + ')');
  ok(lainBerubah === 0, 'vertex NON-cap tidak berubah (' + lainBerubah + ')');
  // cache tetap murni: housing baru sesudah cat = warna asli
  const bersih = G.makeGateHousingGeometry(THREE);
  const cb = bersih.getAttribute('color');
  let samaDenganAsli = true;
  for (let i = 0; i < c0.count; i++) {
    if (Math.abs(c0.getX(i) - cb.getX(i)) > 1e-6) { samaDenganAsli = false; break; }
  }
  ok(samaDenganAsli, 'cache TIDAK tercemar oleh paint');
  ok(bersih === sebelum || bersih !== blok.geometry, 'geometri blok = salinan, bukan cache');
}

// ── CACHE: geometri mode sama dikembalikan objek yang SAMA ──
ok(G.makeGateTopGeometry(THREE, 'AND', false, false) === G.makeGateTopGeometry(THREE, 'AND', false, false),
   'muka atas mode sama = objek cache yang sama');
ok(G.makeGateTopGeometry(THREE, 'AND', false, false) !== G.makeGateTopGeometry(THREE, 'AND', false, true),
   'ON dan OFF = geometri berbeda');

// klik tombol
ok(G.clickGateMode({op:'AND',not:false}, 'OR').op === 'OR', 'klik OR = pindah');
ok(G.clickGateMode({op:'AND',not:false}, 'OR').not === false, 'pindah tidak mengubah NOT');
ok(G.clickGateMode({op:'OR',not:false}, 'NOT').not === true, 'klik NOT = toggle');
ok(G.clickGateMode({op:'OR',not:true}, 'NOT').not === false, 'klik NOT lagi = off');
// normalisasi keadaan ilegal
ok(G.normalizeGateMode({op:null, not:true}).op === 'AND', 'NOT saja dinormalisasi ke AND (tidak bisa ilegal)');
ok(G.normalizeGateMode(null).op === 'AND', 'null → AND');

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
