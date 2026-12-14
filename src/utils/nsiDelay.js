export const NSI_DELAY_SLUG = 'delay';
export const NSI_DELAY_NAME = 'Delay';
export const NSI_DELAY_SIZE = [0.5, 0.7, 0.5];

export const DELAY_RED = '#E01010';
export const DELAY_RED_MUDA = '#FF8A80';
export const DELAY_BIRU = '#A9D9F2';
export const DELAY_BIRU_MUDA = '#D8F2FF';
export const DELAY_KAYU = '#7B4B45';
export const DELAY_KAYU_GELAP = '#2B1713';
export const DELAY_PASIR = '#E8F0E8';
export const DELAY_KUNING = '#D8A83F';

export const DELAY_BUILD = 'wood-v4-texture-grain';
console.log('[Delay] build', DELAY_BUILD);

export const DELAY_FRAME_STYLE = 'wood';        // LOCKED
export const DELAY_ROLE_COLOR = '#D8A83F';      // OUTPUT: ring + connection lines
export const DELAY_SHOW_ROLE_RING = false;       // ring is NOT in reference 094502; owner decision
export const DELAY_CAMERA = { fov: 35, position: [0, 0.78, 1.4], lookAt: [0, 0.35, 0] }; // ~17 deg elevation

const WOOD = { base: '#7B4B45', dark: '#44221E', light: '#92604F' };
const BAND = { base: '#2B1713', dark: '#120907', light: '#3A2019' };
const PTOP = { base: '#4A2A25', dark: '#26120F', light: '#6A413A' };

// ---- dimensions (block units)
const R = 0.23;
const BAND_B = [0.0, 0.03], LAYER_B = [0.03, 0.075];
const LAYER_T = [0.625, 0.67], BAND_T = [0.67, 0.70];
const POST = { r: 0.04, ring: 0.19, y0: 0.07, y1: 0.63, degs: [90, 210, 330] };
const BULB = { rx: 0.15, ry: 0.125, lowY: 0.231, upY: 0.469 };   // flatter, gap to plates ~0.03
const SAND = { k: 0.96, latS: Math.asin(-0.85), apex: 0.028 };

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const nrm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const LDIR = nrm(-0.35, 0.5, 0.8);
const VIEW = nrm(0, 0.3, 1);
const shade = (nx, ny, nz) => 0.70 + 0.40 * Math.max(0, nx * LDIR[0] + ny * LDIR[1] + nz * LDIR[2]);


const hash2 = (ix, iy, seed) => {
  const s = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x, y, seed) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = smooth(0, 1, x - xi), fy = smooth(0, 1, y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

// ---------- procedural wood-grain texture (grayscale multiplier, tileable)
let _woodTex = null;
function getWoodTexture(THREE) {
  if (_woodTex) return _woodTex;
  if (typeof document === 'undefined') return null;
  const S = 512;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgb(246,246,246)'; g.fillRect(0, 0, S, S);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 170; i++) {
    const x0 = rnd() * S, w = 1 + rnd() * 3.5, dark = rnd() < 0.75;
    const gray = dark ? 105 + rnd() * 90 : 250;
    const alpha = dark ? 0.3 + rnd() * 0.5 : 0.5;
    const ph = rnd() * 6.28, amp = rnd() * 3, fr = 0.01 + rnd() * 0.02;
    g.strokeStyle = `rgba(${gray | 0},${gray | 0},${gray | 0},${alpha})`;
    g.lineWidth = w;
    for (const off of [-S, 0, S]) {                       // wrap horizontally so tiles seam cleanly
      g.beginPath();

      for (let y = 0; y <= S; y += 8) {
        const x = x0 + off + Math.sin(y * fr + ph) * amp;
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  for (let i = 0; i < 3500; i++) {                         // fine pores
    const v = 150 + rnd() * 100;
    g.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},0.35)`;
    g.fillRect(rnd() * S, rnd() * S, 1, 2 + rnd() * 4);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (THREE.LinearSRGBColorSpace) t.colorSpace = THREE.LinearSRGBColorSpace;
  _woodTex = t;
  return t;
}

// ---------- buffers / triangles (each vertex: [surfPoint, colorArray, uv])
const newBuf = (stride, uv = false) => ({ stride, p: [], c: [], uv: uv ? [] : null });

function emit(buf, A, B, C) {
  let [pa, ca, ta] = A, [pb, cb, tb] = B, [pc, cc, tc] = C;
  const ux = pb[0] - pa[0], uy = pb[1] - pa[1], uz = pb[2] - pa[2];
  const vx = pc[0] - pa[0], vy = pc[1] - pa[1], vz = pc[2] - pa[2];
  const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
  const nx = pa[3] + pb[3] + pc[3], ny = pa[4] + pb[4] + pc[4], nz = pa[5] + pb[5] + pc[5];
  if (fx * nx + fy * ny + fz * nz < 0) { [pb, pc] = [pc, pb]; [cb, cc] = [cc, cb]; [tb, tc] = [tc, tb]; }
  for (const [p, col, t] of [[pa, ca, ta], [pb, cb, tb], [pc, cc, tc]]) {

    buf.p.push(p[0], p[1], p[2]);
    for (let k = 0; k < buf.stride; k++) buf.c.push(col[k]);
    if (buf.uv) buf.uv.push(t[0], t[1]);
  }
}

// surf(u,v) -> [x,y,z,nx,ny,nz]; grid appends u,v at [6],[7]
function grid(buf, nu, nv, surf, colorFn, uvFn) {
  const V = [];
  for (let i = 0; i <= nu; i++) {
    V[i] = [];
    for (let j = 0; j <= nv; j++) { const p = surf(i / nu, j / nv); p[6] = i / nu; p[7] = j / nv; V[i][j] = p; }
  }
  const tx = (p) => (uvFn ? uvFn(p) : [0, 0]);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = V[i][j], b = V[i + 1][j], c = V[i + 1][j + 1], d = V[i][j + 1];
    const ca = colorFn(a), cb = colorFn(b), cc = colorFn(c), cd = colorFn(d);
    const ta = tx(a), tb = tx(b), tc = tx(c), td = tx(d);
    emit(buf, [a, ca, ta], [b, cb, tb], [c, cc, tc]);
    emit(buf, [a, ca, ta], [c, cc, tc], [d, cd, td]);
  }
}

const side = (cx, cz, r, y0, y1) => (u, v) => {
  const t = u * TAU, c = Math.cos(t), s = Math.sin(t);
  return [cx + r * c, y0 + (y1 - y0) * v, cz + r * s, c, 0, s];
};
const cap = (r, y, up) => (u, v) => {
  const t = u * TAU;
  return [r * v * Math.cos(t), y, r * v * Math.sin(t), 0, up ? 1 : -1, 0];
};
const ell = (cx, cy, cz, rx, ry, rz, lat0, lat1, lon0, lon1, skew = 0) => (u, v) => {

  const lat = lat0 + (lat1 - lat0) * v;
  const lon = lon0 + (lon1 - lon0) * u + skew * (v - 0.5);
  const cl = Math.cos(lat), sl = Math.sin(lat), so = Math.sin(lon), co = Math.cos(lon);
  const n = nrm((cl * so) / rx, sl / ry, (cl * co) / rz);
  return [cx + rx * cl * so, cy + ry * sl, cz + rz * cl * co, n[0], n[1], n[2]];
};

export function makeDelayGeometry(THREE, state = {}) {
  const on = !!state.on;                          // default idle (blue)
  const tint = state.tint || null;                // 'green' for Legacy output
  const green = tint === 'green';
  const C = (h) => new THREE.Color(h);
  const mix = (a, b, t) => a.clone().lerp(b, clamp01(t));
  const pal = (p) => ({ base: C(p.base), dark: C(p.dark), light: C(p.light) });
  const PW = pal(WOOD), PB = pal(BAND), PTOP_C = pal(PTOP);
  const GAIN = getWoodTexture(THREE) ? 1.2 : 1.0; // texture multiplies (<1) -> compensate

  // macro color variation only (fine grain comes from the texture)
  const macro = (P, a, b, seed, amp) => {
    const n = vnoise(a * 10, b * 1.5, seed) * 0.65 + vnoise(a * 24, b * 3, seed + 3) * 0.35;
    const t = (n - 0.5) * 2 * amp;
    return t < 0 ? mix(P.base, P.dark, -t * 1.6) : mix(P.base, P.light, t * 1.3);
  };
  const woodFn = (P, seed, coord, amp = 0.8) => (s) => {
    const [a, b] = coord(s);
    const c = macro(P, a, b, seed, amp), k = shade(s[3], s[4], s[5]) * GAIN;
    return [c.r * k, c.g * k, c.b * k];
  };

  const wd = newBuf(3, true);    // textured wood
  const pl = newBuf(3);          // plain colors (ring, sand)
  const gl = newBuf(4);          // glass
  const CIRC_R = TAU * R, CIRC_P = TAU * POST.r;
  const TU = 0.3, TV = 0.6;      // world size of one texture tile (across / along streak)


  // plates: grain runs along circumference on sides; straight planks on caps
  const plateSide = (P, y0, y1, seed) =>
    grid(wd, 96, 4, side(0, 0, R, y0, y1), woodFn(P, seed, (s) => [s[1], s[6] * CIRC_R]),
      (s) => [s[1] / TU, (s[6] * CIRC_R) / TV]);
  const plateCap = (P, y, up, seed) =>
    grid(wd, 72, 10, cap(R, y, up), woodFn(P, seed, (s) => [s[0], s[2]]),
      (s) => [s[0] / TU, s[2] / TV]);

  plateSide(PB, BAND_B[0], BAND_B[1], 1); plateCap(PB, BAND_B[0], false, 10); // tutup bawah (anti tembus dari bawah)
  plateSide(PW, LAYER_B[0], LAYER_B[1], 2); plateCap(PW, LAYER_B[1], true, 3);
  plateSide(PW, LAYER_T[0], LAYER_T[1], 4); plateCap(PW, LAYER_T[0], false, 5);
  plateSide(PTOP_C, BAND_T[0], BAND_T[1], 6); plateCap(PTOP_C, BAND_T[1], true, 7);

  // thin yellow role ring (optional)
  if (DELAY_SHOW_ROLE_RING) {
    const yel = C(DELAY_ROLE_COLOR);
    const ring = (yc) => grid(pl, 96, 1, side(0, 0, R + 0.003, yc - 0.005, yc + 0.005),
      (s) => { const k = shade(s[3], s[4], s[5]); return [yel.r * k, yel.g * k, yel.b * k]; });
    ring(BAND_B[1]); ring(BAND_T[0]);
  }

  // 3 posts, grain along height
  POST.degs.forEach((deg, idx) => {
    const a = (deg * Math.PI) / 180;
    grid(wd, 48, 12, side(POST.ring * Math.cos(a), POST.ring * Math.sin(a), POST.r, POST.y0, POST.y1),
      woodFn(PW, 20 + idx * 11, (s) => [s[6] * CIRC_P, s[1]]),
      (s) => [(s[6] * CIRC_P) / TU + idx * 0.37, s[1] / TV]);
  });

  // ---- variant colors (more saturated, more opaque glass)
  const gBot = C(on ? '#D40A0A' : green ? '#00C800' : '#7FC4EA');
  const gTop = C(on ? '#FF3030' : green ? '#40FF40' : '#C4EBFF');
  const gRim = C(on ? '#FF9A90' : green ? '#B0FFB0' : '#EAFBFF');
  const gA0 = on ? 0.78 : 0.74, gA1 = 0.96;
  const sandHi = C(on ? '#FF9C90' : green ? '#C8FFC8' : '#E2F2D8');
  const sandLo = C(on ? '#E0584E' : green ? '#80D880' : '#BFD8B4');

  // ---- sand: small mound on lower-bulb floor (opaque, inside glass)
  const SRX = BULB.rx * SAND.k, SRY = BULB.ry * SAND.k;
  const Y_S = BULB.lowY + SRY * Math.sin(SAND.latS);
  const R_S = SRX * Math.cos(SAND.latS);
  const sandSurf = (u, v) => {
    const t = u * TAU, c = Math.cos(t), s = Math.sin(t);
    let r, y, nr, ny;
    if (v < 0.6) {
      const lat = -Math.PI / 2 + (v / 0.6) * (SAND.latS + Math.PI / 2);
      const cl = Math.cos(lat), sl = Math.sin(lat);
      r = SRX * cl; y = BULB.lowY + SRY * sl;
      const n = nrm(cl / SRX, sl / SRY, 0); nr = n[0]; ny = n[1];
    } else {
      const w = (v - 0.6) / 0.4;
      r = R_S * (1 - w); y = Y_S + SAND.apex * (1 - (1 - w) * (1 - w));
      const n = nrm(2 * SAND.apex * (1 - w), R_S, 0); nr = n[0]; ny = n[1];
    }
    return [r * c, y, r * s, nr * c, ny, nr * s];
  };
  const sandTop = Y_S + SAND.apex, sandBot = BULB.lowY - SRY;
  grid(pl, 40, 14, sandSurf, (s) => {
    const col = mix(sandLo, sandHi, (s[1] - sandBot) / (sandTop - sandBot));
    const k = 0.9 + 0.1 * shade(s[3], s[4], s[5]);
    return [col.r * k, col.g * k, col.b * k];
  });


  // ---- glass bulbs: per-vertex alpha, bright rim
  const glassFn = (cy) => (s) => {
    const b = mix(gBot, gTop, (s[1] - (cy - BULB.ry)) / (2 * BULB.ry));
    const f = Math.abs(s[3] * VIEW[0] + s[4] * VIEW[1] + s[5] * VIEW[2]);
    const rim = Math.pow(1 - f, 2.0);
    const col = mix(b, gRim, rim * 0.9);
    return [col.r, col.g, col.b, gA0 + (gA1 - gA0) * rim];
  };
  [BULB.upY, BULB.lowY].forEach((cy) =>
    grid(gl, 40, 22, ell(0, cy, 0, BULB.rx, BULB.ry, BULB.rx, -Math.PI / 2, Math.PI / 2, -Math.PI, Math.PI), glassFn(cy)));

  // ---- highlights: large irregular patches on surface + one rim glint
  const patch = (cy, lat0, lat1, lon0, lon1, skew, peak) =>
    grid(gl, 8, 8, ell(0, cy, 0, BULB.rx * 1.012, BULB.ry * 1.012, BULB.rx * 1.012, lat0, lat1, lon0, lon1, skew),
      (s) => [1, 1, 1, peak * Math.pow(Math.sin(Math.PI * s[6]), 0.2) * Math.pow(Math.sin(Math.PI * s[7]), 0.2)]);

  const attach = (g, b) => {
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, b.stride));
  };
  // opaque = wood group (0) + plain group (1)
  const og = new THREE.BufferGeometry();
  attach(og, { p: wd.p.concat(pl.p), c: wd.c.concat(pl.c), stride: 3 });
  og.setAttribute('uv', new THREE.Float32BufferAttribute(wd.uv.concat(new Array((pl.p.length / 3) * 2).fill(0)), 2));
  og.addGroup(0, wd.p.length / 3, 0);
  og.addGroup(wd.p.length / 3, pl.p.length / 3, 1);
  og.translate(0, -0.35, 0);
  og.computeBoundingSphere();

  const gg = new THREE.BufferGeometry();

  attach(gg, gl);
  gg.translate(0, -0.35, 0);
  gg.computeBoundingSphere();
  return { opaque: og, glass: gg };
}

// ---- materials: opaque is an ARRAY [wood(map), plain]; glass uses vertex alpha
export function makeDelayMaterials(THREE) {
  const tex = getWoodTexture(THREE);
  const wood = new THREE.MeshBasicMaterial({ vertexColors: true, map: tex || null, toneMapped: false, fog: false });
  const plain = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
  const glass = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false,
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.FrontSide,
  });
  return { opaque: [wood, plain], glass };
}

export function makeDelayGroup(THREE, state = {}) {
  const { opaque, glass } = makeDelayGeometry(THREE, state);
  const mats = makeDelayMaterials(THREE);
  const a = new THREE.Mesh(opaque, mats.opaque); a.renderOrder = 1;
  const b = new THREE.Mesh(glass, mats.glass);   b.renderOrder = 10;
  const g = new THREE.Group();
  g.add(a, b);
  g.userData.delay = { opaqueMesh: a, glassMesh: b };
  return g;
}

// Adds a Delay to `parent`; setOn(true/false) switches ON (red) / idle (blue).
export function attachDelay(THREE, parent, opts = {}) {
  let on = !!opts.on, tint = opts.tint || null;
  const mats = makeDelayMaterials(THREE);
  const opaqueMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.opaque); opaqueMesh.renderOrder = 1;

  const glassMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.glass);   glassMesh.renderOrder = 10;
  const group = new THREE.Group();
  if (opts.position) group.position.copy(opts.position);
  group.add(opaqueMesh, glassMesh);

  const rebuild = () => {
    const { opaque, glass } = makeDelayGeometry(THREE, { on, tint });
    opaqueMesh.geometry.dispose(); glassMesh.geometry.dispose();
    opaqueMesh.geometry = opaque; glassMesh.geometry = glass;
  };
  rebuild();
  parent.add(group);

  return {
    group,
    setOn(v) { v = !!v; if (v === on) return; on = v; rebuild(); },
    setTint(v) { v = v || null; if (v === tint) return; tint = v; rebuild(); },
    dispose() {
      parent.remove(group);
      opaqueMesh.geometry.dispose(); glassMesh.geometry.dispose();
      mats.opaque.forEach((m) => m.dispose()); mats.glass.dispose();
    },
  };
}


// ── Mechanics (LATCH: tahan edge lalu teruskan LEVEL permanen) ──
// Aturan pemilik (2026-12-11):
//  • Sinyal ON masuk (tombol sekali, toggle ON) → tahan N detik → OUTPUT = ON
//    PERMANEN (bukan pulse pendek).
//  • Sinyal OFF masuk (toggle OFF, input dihapus) → tahan N detik → OUTPUT = OFF.
//  • Output tetap ON walau kabel input diputus, sampai ada sinyal OFF.
export function captureDelay(THREE, block, level) {
  if (!block || !block.userData || !block.userData.dl) return;
  const st = block.userData.dl;
  st._THREE = THREE;
  // MODE NORMAL = BUTA (perintah pemilik 2026-12-12): tidak peduli nilai input.
  // Setiap sinyal yang ditangkap MEMBALIK output: 1=ON, 2=OFF, 3=ON, ...
  // `level` hanya dipakai bila ingin memaksa nilai tertentu (mis. restore).
  st.nextLevel = (level === undefined) ? !st.latched : !!level;
  // Timer tunggal: sinyal TERBARU menang (hold N detik dari sinyal terakhir).
  st.capturing = true;
  st.captureStartMs = Date.now();
  setDelayState(THREE, block, true);
}
export function stepDelay(block) {
  if (!block || !block.userData || !block.userData.dl) return;
  const st = block.userData.dl;
  if (!st.capturing) return;
  const elapsed = (Date.now() - st.captureStartMs) / 1000;
  if (elapsed < st.delaySec) return;
  st.capturing = false;
  // Level ditahan selesai → teruskan PERMANEN ke output.
  st.latched = !!st.nextLevel;
  st.outputLevel = st.latched ? 'on' : 'off';
  st.outputReady = true;                // loop membaca ini → setSignal permanen
  if (st._THREE) setDelayState(st._THREE, block, false);
}
/** Ambil hasil latch yang siap diteruskan (dipanggil loop animate). */
export function consumeDelayOutput(block) {
  if (!block || !block.userData || !block.userData.dl) return null;
  const st = block.userData.dl;
  if (!st.outputReady) return null;
  st.outputReady = false;
  return { on: !!st.latched };
}
export function setDelayDuration(block, sec) {
  if (!block || !block.userData || !block.userData.dl) return;
  let v = parseFloat(sec);
  if (!isFinite(v)) v = 1;
  v = Math.max(0.05, Math.min(10, v));
  v = Math.round(v * 100) / 100;
  block.userData.dl.delaySec = v;
}
export function paintDelay(THREE, block, hex) {
  if (!block || !block.userData || !hex) return false;
  const st = block.userData.dl || (block.userData.dl = { on: false, capturing: false, delaySec: 1 });
  st.paintColor = hex;
  const apply = (geo) => {
    if (!geo) return false;
    const c = geo.getAttribute('color');
    const groups = geo.groups || [];
    if (!c || !groups.length) return false;
    const painted = new THREE.Color(hex);
    const g0 = groups[0];
    let touched = false;
    for (let i = g0.start; i < g0.start + g0.count; i++) {
      c.setXYZ(i, painted.r, painted.g, painted.b);
      touched = true;
    }
    if (touched) c.needsUpdate = true;
    return touched;
  };
  let touched = apply(block.geometry);
  if (st._allGeo) st._allGeo.forEach(apply);
  return touched;
}

// ── Game-integration wrappers ──
export function attachDelayParts(THREE, block, on) {
  if (!block) return block;
  const stale = [];
  block.children.forEach((c) => { if (c && c.userData && c.userData.isDelayGlass) stale.push(c); });
  stale.forEach((c) => { block.remove(c); try { c.geometry && c.geometry.dispose(); } catch (e) {} });
  block.userData = block.userData || {};
  block.userData.isDelay = true;
  // ⚠️ BUG KRITIS TERUKUR 2026-12-15 ("undo/redo -> kaca hilang & Delay
  //    lumpuh"): dulu SELURUH userData.dl ditimpa objek BARU -> delaySec
  //    kembali 1, tint/status hilang. Setelah undo, Delay tidak bisa
  //    menampung sinyal lagi. SEKARANG: pertahankan state lama, hanya
  //    status ON yang diperbarui.
  const lama = block.userData.dl || {};
  block.userData.dl = {
    on: !!on,
    capturing: !!on,
    delaySec: typeof lama.delaySec === 'number' ? lama.delaySec : 1,
    captureStartMs: on ? (lama.captureStartMs || Date.now()) : 0,
    outputPulsed: false,
    _THREE: THREE,
    legacy: !!lama.legacy,
    legacyLevel: lama.legacyLevel,
    tint: lama.tint || null,
    paintColor: lama.paintColor,
  };
  setDelayState(THREE, block, !!on);
  return block;
}
export function setDelayTint(THREE, block, tint) {
  if (!block || !block.userData || !block.userData.dl) return;
  const st = block.userData.dl;
  st.tint = tint || null;
  setDelayState(THREE, block, !!st.on);
}
export function setDelayState(THREE, block, on) {
  if (!block) return;
  block.userData = block.userData || {};
  const st = block.userData.dl || (block.userData.dl = { on: false, capturing: false, delaySec: 1, captureStartMs: 0, outputPulsed: false, _THREE: null, legacy: false });
  st.on = !!on; st.capturing = !!on;
  const stale = [];
  block.children.forEach((c) => { if (c && c.userData && c.userData.isDelayGlass) stale.push(c); });
  stale.forEach((c) => { block.remove(c); try { c.geometry && c.geometry.dispose(); } catch (e) {} });
  const { opaque, glass } = makeDelayGeometry(THREE, { on: !!on, tint: st.tint || null });
  const mats = makeDelayMaterials(THREE);
  if (block.geometry && typeof block.geometry.dispose === 'function') { try { block.geometry.dispose(); } catch (e) {} }
  block.geometry = opaque;
  if (block.material !== mats.opaque) block.material = mats.opaque;
  // simpan geometri state sekarang supaya paint bisa di-apply ke keduanya
  st._allGeo = st._allGeo || [];
  if (st._allGeo.indexOf(opaque) < 0) st._allGeo.push(opaque);
  if (st._allGeo.length > 2) st._allGeo.shift();
  if (st.paintColor) paintDelay(THREE, block, st.paintColor);
  const glassMesh = new THREE.Mesh(glass, mats.glass);
  glassMesh.renderOrder = 10;
  glassMesh.userData = glassMesh.userData || {};
  glassMesh.userData.isDelayGlass = true;
  block.add(glassMesh);
  return block;
}


// ── Legacy mode adapter (dimodelkan oleh BlockSimulator3D) ──
// Fungsi-fungsi ini dipanggil game; modul legacy di-import oleh game.
export function toggleDelayLegacy(THREE, block, on, binding) {
  if (!block || !block.userData) return;
  const st = block.userData.dl || (block.userData.dl = {});
  st.legacy = !!on;
  // Hentikan siklus normal saat masuk legacy, dan sebaliknya.
  st.capturing = false;
  st.on = false;
  setDelayState(THREE, block, false);
  if (block.userData.legacyCtl) {
    try { block.userData.legacyCtl.reset(); } catch (e) {}
  }
}
