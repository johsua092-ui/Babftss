"""
grab_cake_icon.py — render IKON Cake (NSI L2, bab 227) dari GEOMETRI+MATERIAL ASLI.
Cake = vertex-color murni (makeCakeMaterials: MeshBasicMaterial, tanpa cahaya).
Ikon di-render dari makeCakeGeometry + makeCakeMaterials supaya PERSIS seperti
tampil di app. Latar TRANSPARAN. Ukuran 256x256 (konsisten ikon NSI lain).
Pola: grab_bread_icon.py.
"""
import time, base64, os, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
try:
    from cdp import Tab
except Exception:
    from cdp_babft import Tab
REPO = r"C:\Users\user\Babft Project\Babftss-main"
DST = os.path.join(REPO, "public", "blocks", "icon")
URL = "http://127.0.0.1:5173/iconcake.html"

HTML = r"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>ICON CAKE</title>
<style>html,body{margin:0;background:transparent}canvas{display:block}</style></head>
<body>
<script type="module">
import * as THREE from '/node_modules/three/build/three.module.js';
import { makeCakeGeometry, getNsiSize, NSI_CAKE_SLUG } from '/src/utils/blockShapes.js';
import { makeCakeMaterials } from '/src/utils/blockMaterials.js';

const SZ = 256;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(SZ, SZ);
renderer.setClearColor(0x000000, 0);            // latar transparan
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const geo = makeCakeGeometry(THREE);
const mat = makeCakeMaterials(THREE);           // MeshBasicMaterial vertexColors
const mesh = new THREE.Mesh(geo, mat);
scene.add(mesh);
// Cake = vertex-color dibakar → TIDAK butuh cahaya (MeshBasicMaterial).

const sz = getNsiSize(NSI_CAKE_SLUG);           // [0.7, 0.5, 0.7]
const lebar = Math.max(sz[0], sz[2]);           // 0.7 (pipih, lebar = panjang)
const tinggi = sz[1];                           // 0.5
// fit: pakai diagonal XZ + tinggi supaya seluruh kue masuk frame
const fit = Math.sqrt(lebar*lebar + tinggi*tinggi);
const fill = 0.72, fov = 30;
const dist = (fit / 2) / Math.tan((fov * Math.PI / 180) / 2) / fill;

const cam = new THREE.PerspectiveCamera(fov, 1, 0.01, 100);
// sudut 3/4 sedikit di atas-depan → slab krim + drip samping terlihat
cam.position.set(dist * 0.55, dist * 0.42, dist * 0.78);
cam.lookAt(0, -0.02, 0);

let done = false;
const go = () => { if (done) return; done = true;
  renderer.render(scene, cam);
  window.__ICON_DATA = renderer.domElement.toDataURL('image/png');
  window.__ICON_READY = true; };
// tanpa rAF (tab hidden = 0 frame). render langsung + retry.
function attempt(n) {
  renderer.render(scene, cam);
  if (n >= 8) { go(); return; }
  setTimeout(() => attempt(n + 1), 350);
}
attempt(0);
</script></body></html>
"""
open(os.path.join(REPO, "iconcake.html"), "w", encoding="utf-8").write(HTML)
print("halaman ikon cake dibuat")

t = Tab(URL, allow_any=True)
t.send("Page.navigate", url=URL)
time.sleep(6)
ok = False
for _ in range(60):
    try:
        if t.eval("(function(){return !!window.__ICON_READY})()"):
            ok = True; break
    except Exception:
        pass
    time.sleep(1)
print("ready:", ok)
if not ok:
    t.send("Page.reload"); time.sleep(8)
    for _ in range(40):
        try:
            if t.eval("(function(){return !!window.__ICON_READY})()"):
                ok = True; break
        except Exception:
            pass
        time.sleep(1)
    print("ready (retry):", ok)
if ok:
    d = t.eval("window.__ICON_DATA")
    if d and "," in d:
        raw = base64.b64decode(d.split(",", 1)[1])
        open(os.path.join(DST, "cake.png"), "wb").write(raw)
        print("cake.png", len(raw), "bytes")
    else:
        print("DATA kosong")
else:
    print("GAGAL: halaman ikon tidak siap")
