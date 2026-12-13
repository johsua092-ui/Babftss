// Uji aturan pemilik: sambungan TAK TERBATAS + Gate 2 port + clone/mirror waras.
const THREE = await import('./node_modules/three/build/three.module.js');
const B = await import('./src/utils/nsiBinding.js');
const G = await import('./src/utils/nsiGate.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

const scene = new THREE.Scene();
const blocks = [];
function mkGate(no) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.375, 0.5), new THREE.MeshBasicMaterial());
  m.userData = { isBlock: true, blockSlug: 'gate', isGate: true, gate: { op: 'AND', not: false }, gateOn: false, nsiL3No: no };
  m.uuid = 'gate-' + no;
  scene.add(m); blocks.push(m); return m;
}
function mkInput(id) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  m.userData = { isBlock: true, blockSlug: 'switch', isSwitch: true, sw: { on: false } };
  m.uuid = id;
  scene.add(m); blocks.push(m); return m;
}
const binding = B.createBindingSystem(THREE, { scene, getBlocks: () => blocks, toast: Object.assign(() => {}, { success: () => {}, info: () => {}, warning: () => {}, error: () => {} }) });
binding.enable();

const gate = mkGate(1);
const s1 = mkInput('in-A'), s2 = mkInput('in-B');
const s3 = mkInput('in-C'), s4 = mkInput('in-D');

// klik berpasangan: input -> gate (urutan acak, tidak boleh ada yang ditolak)
const klik = (inp, out) => binding.click(inp, { shift: false }) || binding.click(out, { shift: false });
// pakai click dua kali: pilih input, lalu klik gate
function hubungkan(inp, out) {
  binding.click(inp, { shift: false });
  return binding.click(out, { shift: false });
}
const r1 = hubungkan(s1, gate);
const r2 = hubungkan(s2, gate);
const r3 = hubungkan(s3, gate);
const r4 = hubungkan(s4, gate);
console.log('hasil 4 sambungan:', [r1, r2, r3, r4].map(r => r && (r.reason || r.ok !== undefined ? (r.reason || 'ok:' + r.ok) : 'rec')));
ok(binding.__stats().wires === 4, '4 kabel ke SATU Gate diterima (tak terbatas), dapat ' + binding.__stats().wires);

// port tersimpan per kabel, A/B bergantian
const wires = binding.__wiresForTest ? binding.__wiresForTest() : null;
const ports = binding.gatePorts(gate);
ok(ports.n === 4, 'gatePorts membaca 4 kabel, dapat ' + ports.n);

// AND: A=true (s1 ON), B=true (s2 ON) -> 1 ; s3/s4 di OR port masing2
binding.setSignal(s1, true);
binding.setSignal(s2, true);
binding.setSignal(s3, false);
binding.setSignal(s4, false);
const pOn = binding.gatePorts(gate);
ok(pOn.a === true, 'port A = OR(s1,s3) = true');
ok(pOn.b === true, 'port B = OR(s2,s4) = true');
ok(G.evalGate('AND', false, pOn.a, pOn.b) === true, 'AND(A,B) = 1');

// OR multi: cabut s1 -> A masih dari s3? (s3 false) -> A=false
binding.setSignal(s1, false);
const pOff = binding.gatePorts(gate);
ok(pOff.a === false, 'port A ikut OFF setelah s1 OFF (s3 OFF)');
ok(pOff.b === true, 'port B TIDAK terpengaruh (tetap true)');

// sambungan ke-5+ tetap diterima
const s5 = mkInput('in-E');
const r5 = hubungkan(s5, gate);
ok(binding.__stats().wires === 5, 'kabel ke-5 diterima (tak terbatas)');

// output: gate -> gate lain (peran ganda, tanpa butuh DOM aura bohlam)
const g2 = mkGate(2);
hubungkan(gate, g2);
ok(binding.__stats().wires === 6, 'gate -> gate2 tersambung');

// fan-out tak terbatas: gate -> gate3 juga
const g3 = mkGate(3);
hubungkan(gate, g3);
ok(binding.__stats().wires === 7, 'output Gate ke 2 gate lain (fan-out tak terbatas)');

// settle: tidak crash & stabil
const st = binding.settleGates();
ok(st && typeof st.stable === 'boolean', 'settleGates mengembalikan hasil stabil, dapat ' + JSON.stringify(st));

// ══ BUFFER: 1 kabel input = meneruskan sinyal, 2 kabel = aturan gerbang ══
for (const op of ['AND', 'OR', 'XOR']) {
  const g = mkGate('buf-' + op);
  g.userData.gate = { op, not: false };
  const inp = mkInput('buf-in-' + op);
  hubungkan(inp, g);
  binding.setSignal(inp, true);
  binding.settleGates();
  ok(g.userData.gateOn === true, op + ' dengan 1 kabel: 1 masuk -> 1 keluar (buffer)');
  binding.setSignal(inp, false);
  binding.settleGates();
  ok(g.userData.gateOn === false, op + ' dengan 1 kabel: 0 masuk -> 0 keluar (buffer)');
  // kabel kedua -> aturan gerbang penuh
  const inp2 = mkInput('buf-in2-' + op);
  hubungkan(inp2, g);
  binding.setSignal(inp, true);
  binding.setSignal(inp2, false);
  binding.settleGates();
  const harap = op === 'AND' ? false : true;   // AND(1,0)=0 ; OR(1,0)=1 ; XOR(1,0)=1
  ok(g.userData.gateOn === harap, op + ' dengan 2 kabel: aturan gerbang (' + harap + ')');
}

// ══ LAPORAN PEMILIK 2026-12-13: (a) Gate AND menyala TERUS setelah input
//    diputus, (b) NAND/NOR/XNOR tidak menyalakan gerbang di depannya =================================================
// (a) AND: 2 input (A=1, B=0) -> 0. Putus kabel B -> 1 kabel = BUFFER 1 -> 1.
//     Lalu putus SEMUA kabel -> tidak ada input -> 0 (bukan nyala terus).
{
  const g = mkGate('lepas');
  const i1 = mkInput('lepas-1'), i2 = mkInput('lepas-2');
  hubungkan(i1, g); hubungkan(i2, g);
  binding.setSignal(i1, true); binding.setSignal(i2, false);
  binding.settleGates();
  ok(g.userData.gateOn === false, '(a) AND A=1 B=0 -> 0, dapat ' + g.userData.gateOn);
  // putus kabel kedua lewat klik (jalur UI yang sama)
  binding.click(i2, {}); binding.click(g, {});
  binding.setSignal(i1, true);
  binding.settleGates();
  ok(g.userData.gateOn === true, '(a) setelah 1 kabel tersisa: BUFFER 1 -> 1, dapat ' + g.userData.gateOn);
  binding.click(i1, {}); binding.click(g, {});
  binding.settleGates();
  ok(g.userData.gateOn === false, '(a) semua kabel putus -> 0 (tidak nyala terus), dapat ' + g.userData.gateOn);
}

// (b) NAND -> OR dengan 1 kabel: NAND tanpa input = 1 (NOT dari 0) -> OR harus NYALA.
for (const [opN, opDepan] of [['AND', 'OR'], ['OR', 'AND'], ['XOR', 'OR']]) {
  const sumber = mkGate('dep-' + opN);
  sumber.userData.gate = { op: opN, not: true };     // NAND / NOR / XNOR
  const tujuan = mkGate('tuj-' + opN);
  tujuan.userData.gate = { op: opDepan, not: false };
  hubungkan(sumber, tujuan);                        // 1 kabel saja
  binding.settleGates();
  const harap = opN + '+NOT tanpa input = 1 -> ' + opDepan + '(1) = 1';
  ok(tujuan.userData.gateOn === true, '(b) ' + harap + ', dapat ' + tujuan.userData.gateOn);
}

// ══ SKENARIO PERSIS PEMILIK (2026-12-13) ═════════════════════════════════
// (a) AND -> toggle ON -> toggle DIHAPUS -> AND tidak boleh nyala terus.
// (b) NAND -> OR 1 kabel: OR nyala. Lalu OR dapat kabel ke-2 dari toggle OFF
//     -> OR langsung mematuhi aturan gerbang (2 kabel), tanpa basi.
{
  const g = mkGate('sken-a');
  const t = mkInput('sken-a-in');
  hubungkan(t, g);
  binding.setSignal(t, true);
  binding.settleGates();
  ok(g.userData.gateOn === true, '(a) AND 1 kabel ON = buffer 1, dapat ' + g.userData.gateOn);
  // toggle DIHAPUS dari scene (pemilik: "saya delete input togglenya")
  scene.remove(t); blocks.splice(blocks.indexOf(t), 1);
  binding.update();          // jalur per frame app: reconcile kabel + settle
  binding.settleGates();
  ok(g.userData.gateOn === false, '(a) toggle dihapus -> AND 0 (tidak nyala terus), dapat ' + g.userData.gateOn);
}
{
  const nand = mkGate('sken-b-nand');
  nand.userData.gate = { op: 'AND', not: true };
  const or = mkGate('sken-b-or');
  or.userData.gate = { op: 'OR', not: false };
  hubungkan(nand, or);
  binding.settleGates();
  ok(or.userData.gateOn === true, '(b) NAND(1) -> OR 1 kabel = buffer 1, dapat ' + or.userData.gateOn);
  // kabel ke-2 ke OR dari toggle OFF -> OR(1,0) = 1 (tetap), lalu toggle ON -> OR(1,1) = 1
  const t2 = mkInput('sken-b-in2');
  hubungkan(t2, or);
  binding.settleGates();
  ok(or.userData.gateOn === true, '(b) OR 2 kabel (1,0) = 1, dapat ' + or.userData.gateOn);
  // NAND input ON+ON -> 0 -> OR(0,0) = 0
  const a1 = mkInput('sken-b-a1'), a2 = mkInput('sken-b-a2');
  hubungkan(a1, nand); hubungkan(a2, nand);
  binding.setSignal(a1, true); binding.setSignal(a2, true);
  binding.settleGates();
  ok(nand.userData.gateOn === false, '(b) NAND(1,1) = 0, dapat ' + nand.userData.gateOn);
  ok(or.userData.gateOn === false, '(b) OR(0,0) = 0 setelah update, dapat ' + or.userData.gateOn);
}

// ══ REGRESI 2026-12-13: DATA gateOn dan VISUAL indikator harus SELALU sama.
// Bug nyata sebelumnya: settle mengubah gateOn lebih dulu -> loop frame tidak
// melihat perubahan -> muka tetap OFF padahal data true ("buffer tidak hijau").
{
  let dipanggil = [];
  binding.registerGateVisual((g, m, on) => { dipanggil.push([g.uuid, m.op, m.not, on]); });
  const g = mkGate('vis-1');
  const t = mkInput('vis-in');
  hubungkan(t, g);
  dipanggil = [];
  binding.setSignal(t, true);
  binding.settleGates();
  ok(g.userData.gateOn === true, 'visual: data ON');
  ok(dipanggil.some(d => d[0] === g.uuid && d[3] === true), 'visual: notifier dipanggil saat data berubah (dapat ' + JSON.stringify(dipanggil.length) + ')');
  dipanggil = [];
  binding.setSignal(t, false);
  binding.settleGates();
  ok(g.userData.gateOn === false, 'visual: data OFF');
  ok(dipanggil.some(d => d[0] === g.uuid && d[3] === false), 'visual: notifier dipanggil saat kembali OFF');
}

// ══ LAPORAN PEMILIK 2026-12-13 (lanjutan): "perubahan pada gate tapi tidak
//    dengan output". Kabel 1 -> 2: Gate berubah, OUTPUT di belakang WAJIB ikut.
{
  const g = mkGate('out-1');
  const t = mkInput('out-in');
  // output ber-driver (tanpa DOM): catat setiap nilai yang diterima
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3,0.45,0.3), new THREE.MeshBasicMaterial());
  // output NYATA (light_bulb) + driver pencatat: jalur driver berjalan SEBELUM
  // kode lampu yang butuh DOM, jadi nilai yang diterima output bisa dibuktikan.
  lamp.userData = { isBlock: true, blockSlug: 'light_bulb' }; lamp.uuid = 'lamp-out';
  scene.add(lamp); blocks.push(lamp);
  const diterima = [];
  binding.registerOutputDriver('light_bulb', (b, on) => { diterima.push(on); });
  hubungkan(t, g);                             // 1 kabel masuk gate
  binding.click(g, {});                        // klik 1 = pilih gate (peran ganda)
  binding.click(g, {});                        // klik 2 = batalkan pilihan
  hubungkan(g, lamp);                          // 1 kabel gate -> output
  binding.setSignal(t, true);
  binding.settleGates();
  // TANPA bantuan: output harus ikut dari settle saja
  ok(g.userData.gateOn === true, 'output: gate buffer 1 = 1');
  ok(diterima[diterima.length - 1] === true, 'output: output menerima ON saat buffer 1 (dapat ' + JSON.stringify(diterima) + ')');
  // kabel ke-2 masuk gate dari toggle OFF -> AND(1,0) = 0
  const t2 = mkInput('out-in2');
  hubungkan(t2, g);
  binding.setSignal(t2, false);
  binding.settleGates();
  ok(g.userData.gateOn === false, 'output: 2 kabel AND(1,0) = 0');
  // TANPA bantuan: output harus ikut dari settle saja
  ok(diterima[diterima.length - 1] === false, 'output: output WAJIB menerima OFF setelah gate jadi 0 (bukan tetap nyala), dapat ' + JSON.stringify(diterima));
}

// ══ LOOP / CLOCK (laporan pemilik 2026-12-13 "loop kok gak kedap kedip"):
//    rangkaian berumpan balik yang tak punya titik tetap WAJIB berganti nilai
//    tiap panggilan settle (= berkedip), bukan terkunci di satu paritas.
{
  const t = mkInput('osc-t');
  t.userData.sw = { on: true };
  const nand = mkGate('osc-nand'); nand.userData.gate = { op: 'AND', not: true };
  const or = mkGate('osc-or');     or.userData.gate = { op: 'OR', not: false };
  hubungkan(t, nand); hubungkan(nand, or); hubungkan(or, nand);   // umpan balik
  binding.settleGates();
  const j = [];
  for (let f = 0; f < 8; f++) { binding.settleGates(); j.push(nand.userData.gateOn ? 1 : 0); }
  ok(j.some(v => v === 1) && j.some(v => v === 0), 'clock: nilai BERGANDA antar settle (berkedip), dapat ' + j.join(''));
  // rangkaian stabil tetap stabil (tidak ikut berkedip)
  const tg = mkInput('osc-stabil');
  const g = mkGate('osc-g');
  hubungkan(tg, g);
  binding.setSignal(tg, true);
  const k = [];
  for (let f = 0; f < 5; f++) { binding.settleGates(); k.push(g.userData.gateOn ? 1 : 0); }
  ok(k.every(v => v === 1), 'clock: rangkaian stabil TIDAK berkedip, dapat ' + k.join(''));
}

// ══ LOOP DELAY-GATE (perintah pemilik 2026-12-13): level keluaran Delay
//    diteruskan ke Gate lewat setSignal, dan Gate membacanya.
{
  const g = mkGate('dl-loop');
  g.userData.gate = { op: 'OR', not: true };
  const d = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.375,0.5), new THREE.MeshBasicMaterial());
  d.userData = { isBlock: true, blockSlug: 'delay', isDelay: true,
    dl: { on: false, capturing: false, delaySec: 0.2, captureStartMs: 0,
          outputPulsed: false, legacy: false, latched: false, outputLevel: 'off' } };
  d.uuid = 'dl-loop-1'; scene.add(d); blocks.push(d);
  hubungkan(g, d);
  binding.click(d, {}); binding.click(d, {});     // pilih lalu batalkan (peran ganda)
  hubungkan(d, g);
  ok(binding.__stats().wires >= 2, 'delay-loop: dua kabel terbentuk (' + binding.__stats().wires + ')');
  // Level keluaran Delay diteruskan lewat setSignal ke peta sinyal, lalu
  // dibaca Gate. Bukti: Gate mengikuti level itu (NOT dari buffer).
  binding.setSignal(d, true);
  binding.settleGates();
  const saat1 = g.userData.gateOn;
  binding.setSignal(d, false);
  binding.settleGates();
  const saat0 = g.userData.gateOn;
  ok(saat1 !== saat0, 'delay-loop: Gate mengikuti level Delay (1 -> ' + saat1 + ', 0 -> ' + saat0 + ')');
}

console.log('\nRESULT ' + pass + '/' + (pass + fail) + (fail ? '  ADA FAIL' : '  SEMUA LULUS'));
process.exit(fail ? 1 : 0);
