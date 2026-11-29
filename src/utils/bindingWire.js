// ══════════════════════════════════════════════════════════════════════════
// bindingWire.js — KABEL BINDING (BAB 258) — DESAIN v3 (perintah Claude terbaru)
// ══════════════════════════════════════════════════════════════════════════
// Pendekatan: RIBBON + SHADER "AM WAVE" (bukan TubeGeometry, bukan InstancedMesh).
//  - Geometri: pita 2 vertex per sampel sepanjang kurva (400 sampel).
//  - Vertex shader: pita selalu menghadap kamera (cross(tangent, view)).
//  - Fragment shader: topeng ELIPS per-loop `fract(vU*loops - phase)` sehingga
//    bentuknya deretan elips bersinggungan; phase bergeser = gelombang jalan
//    dari INPUT ke OUTPUT (arah = u membesar).
//  - Parameter Claude: loops 15, ratio (lebar:tinggi) 1,95, speed 3 elips/detik,
//    samples 400, tanpa envelope kembang-kempis.
//  - Warna 3 stop: #B348B8 → #C8977A → #B4B847.
// ══════════════════════════════════════════════════════════════════════════

export const WIRE_COLOR_INPUT = 0xb348b8;   // ujung input
export const WIRE_COLOR_MID = 0xc8977a;     // peach (perintah Claude terbaru)
export const WIRE_COLOR_OUTPUT = 0xb4b847;  // ujung output

export const WIRE_LOOPS = 15;
export const WIRE_RATIO = 1.95;             // lebar : tinggi elips
export const WIRE_SPEED = 3;                // elips/detik
export const WIRE_SAMPLES = 400;
// KETEBALAN KONSTAN (permintaan pemilik 2026-11-29): ukuran elips TIDAK
// boleh mengecil/membesar mengikuti panjang kabel. Sebelumnya halfW =
// (panjang/loops)/ratio/2 → saat item didekatkan kabel jadi kecil.
export const WIRE_THICK = 0.10;             // diameter elips (blok), tetap
// LOOP OTOMATIS (permintaan pemilik 2026-11-29): jumlah loop dihitung dari
// panjang kabel / panjang satu elips, sehingga UKURAN elips tetap sama
// (tidak melar) walau jarak antar item berubah. Loop bukan angka tetap 15.
export const WIRE_CELL = WIRE_THICK * 1.95;  // panjang 1 elips ≈ 0,195 blok

function loopsForLength(length, cell = WIRE_CELL) {
  return Math.max(3, Math.min(400, Math.round(length / cell)));
}

/** Kurva 3 titik kontrol + sag 10% (8–12%), tension 0,5. */
export function makeWireCurve(THREE, a, b, sagPct = 0.10, floorY = 0.05) {
  const dist = a.distanceTo(b);
  const minY = Math.min(a.y, b.y);
  const allow = Math.max(0, minY - floorY - 0.02);
  const sag = Math.min(dist * sagPct, allow);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  mid.y -= sag;
  return new THREE.CatmullRomCurve3([a.clone(), mid, b.clone()], false, 'catmullrom', 0.5);
}

/** Susun data pita (posisi, tangent, side, along) + halfW KONSTAN. */
function buildRibbon(THREE, curve, samples, loops, ratio, thick) {
  const halfW = thick * 0.5;                    // KONSTAN — tidak ikut panjang
  const pos = [], tan = [], side = [], along = [], idx = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;                      // u=0 → INPUT, u=1 → OUTPUT
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    for (const s of [-1, 1]) {
      pos.push(p.x, p.y, p.z);
      tan.push(t.x, t.y, t.z);
      side.push(s);
      along.push(u);
    }
    if (i < samples) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  return { pos, tan, side, along, idx, halfW };
}

export function makeBindingWire(THREE, from, to, opts = {}) {
  const ratio = opts.ratio ?? WIRE_RATIO;
  const speed = opts.speed ?? WIRE_SPEED;
  const samples = opts.samples ?? WIRE_SAMPLES;
  const thick = opts.thick ?? WIRE_THICK;
  const curve = makeWireCurve(THREE, from, to, opts.sagPct ?? 0.10, opts.floorY ?? 0.05);
  const cell = opts.cell ?? (thick * ratio);
  const loops = opts.loops ?? loopsForLength(curve.getLength(), cell);
  const rb = buildRibbon(THREE, curve, samples, loops, ratio, thick);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(rb.pos, 3));
  geo.setAttribute('tangentDir', new THREE.Float32BufferAttribute(rb.tan, 3));
  geo.setAttribute('side', new THREE.Float32BufferAttribute(rb.side, 1));
  geo.setAttribute('along', new THREE.Float32BufferAttribute(rb.along, 1));
  geo.setIndex(rb.idx);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      halfW: { value: rb.halfW },
      loops: { value: loops },
      phase: { value: 0 },
      ratioHW: { value: 1.04 },
      c0: { value: new THREE.Color('#B348B8') },
      c1: { value: new THREE.Color('#C8977A') },
      c2: { value: new THREE.Color('#B4B847') },
    },
    vertexShader: /* glsl */`
      attribute vec3 tangentDir; attribute float side; attribute float along;
      uniform float halfW;
      varying float vU; varying float vV;
      void main() {
        vec3 view = cameraPosition - position;   // mesh di identity (koordinat dunia)
        vec3 r = cross(tangentDir, view);        // tegak lurus kabel DAN arah pandang
        float l = length(r);
        r = l > 1e-5 ? r / l : vec3(0.0, 1.0, 0.0);
        vec3 w = position + r * side * halfW;
        vU = along; vV = side;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float loops, phase, ratioHW;
      uniform vec3 c0, c1, c2;
      varying float vU; varying float vV;
      void main() {
        float ph = fract(vU * loops - phase);    // fase bergeser -> gelombang jalan
        float x = ph * 2.0 - 1.0;
        float y = vV * ratioHW;
        float d = x * x + y * y;                 // <1 = di dalam elips
        float aa = fwidth(d);
        float a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
        if (a < 0.01) discard;
        vec3 col = vU < 0.5 ? mix(c0, c1, vU * 2.0) : mix(c1, c2, vU * 2.0 - 1.0);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.userData.isBindingWire = true;
  mesh.userData.curve = curve;
  mesh.userData.__loops = loops;
  mesh.userData.__samples = samples;
  mesh.userData.__ratio = ratio;
  mesh.userData.__thick = thick;
  mesh.userData.__cell = cell;
  mesh.userData.__t = 0;
  mesh.userData.__speed = speed;

  const setPhase = (t) => { mat.uniforms.phase.value = t; };
  // API seragam: nsiBinding memanggil animate(dt); Claude menamai update(dt, active).
  mesh.userData.update = (dt, active = true) => {
    if (active) mesh.userData.__t += (dt || 0) * speed;
    setPhase(mesh.userData.__t);
  };
  mesh.userData.animate = (dt) => mesh.userData.update(dt, true);
  return mesh;
}

/** Perbarui lintasan kabel bila salah satu ujung bergerak (rebuild atribut). */
export function updateWireEnds(THREE, mesh, from, to, opts = {}) {
  const ratio = mesh.userData.__ratio ?? WIRE_RATIO;
  const samples = mesh.userData.__samples ?? WIRE_SAMPLES;
  const thick = mesh.userData.__thick ?? WIRE_THICK;
  const cell = mesh.userData.__cell ?? (thick * ratio);
  const curve = makeWireCurve(THREE, from, to, opts.sagPct ?? 0.10, opts.floorY ?? 0.05);
  // LOOP OTOMATIS: makin panjang → loop bertambah; makin dekat → berkurang.
  // Ukuran elips (cell) tetap. Uniform shader diperbarui tanpa rebuild mesh.
  const loops = loopsForLength(curve.getLength(), cell);
  mesh.userData.__loops = loops;
  const rb = buildRibbon(THREE, curve, samples, loops, ratio, thick);
  const geo = mesh.geometry;
  geo.attributes.position.array.set(rb.pos);
  geo.attributes.tangentDir.array.set(rb.tan);
  geo.attributes.side.array.set(rb.side);
  geo.attributes.along.array.set(rb.along);
  geo.attributes.position.needsUpdate = true;
  geo.attributes.tangentDir.needsUpdate = true;
  geo.attributes.side.needsUpdate = true;
  geo.attributes.along.needsUpdate = true;
  geo.computeBoundingSphere();
  if (mesh.material && mesh.material.uniforms) {
    if (mesh.material.uniforms.halfW) mesh.material.uniforms.halfW.value = rb.halfW;
    if (mesh.material.uniforms.loops) mesh.material.uniforms.loops.value = loops;
  }
  mesh.userData.curve = curve;
}
