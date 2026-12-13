// Legacy mode untuk Delay: kotak billboard 2D berisi jendela yang bergeser
// melewati strip [hijau][hitam][merah]. Tidak mengubah geometri kayu/kaca.

export const LEGACY = {
  SIZE: 0.24,            // sisi kotak (block) — lebih besar, jelas terlihat
  CENTER_Y: 0,           // leher dua bola (geometri Delay origin di TENGAH, sudah -0.35)
  CANVAS_PX: 64,
  PULSE_SEC: 0.5,        // lama sinyal keluar menyala
  COLORS: { green: '#66FF66', black: '#000000', red: '#FF0000' },
};

export function createLegacyBar(THREE) {
  const N = LEGACY.CANVAS_PX;
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const ctx = cv.getContext('2d');

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;

  // AKAR MASALAH "tembus": pass TRANSPARAN (kaca) SELALU digambar setelah pass
  // OPAK, berapa pun renderOrder sprite opak. Jadi sprite wajib ikut antrean
  // TRANSPARAN (transparent:true) + renderOrder LEBIH TINGGI dari kaca (10)
  // supaya digambar TERAKHIR dan menutupi kaca sepenuhnya (alpha 1 = full cover).
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, opacity: 1.0, alphaTest: 0.5,
    depthTest: false, depthWrite: false, fog: false, toneMapped: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(LEGACY.SIZE, LEGACY.SIZE, 1);
  sprite.position.set(0, LEGACY.CENTER_Y, 0);
  sprite.renderOrder = 999;
  sprite.visible = false;

  let lastKey = -1;

  // x: 0..2 = posisi jendela (lebar 1) di atas strip [hijau 0..1][hitam 1..2][merah 2..3].
  //   x=0 -> jendela [0,1] = hijau PENUH
  //   x=1 -> jendela [1,2] = hitam PENUH
  //   x=2 -> jendela [2,3] = merah PENUH
  function paint(x) {
    const key = Math.round(x * N);
    if (key === lastKey) return;
    lastKey = key;
    const c = LEGACY.COLORS;
    ctx.fillStyle = c.black;
    ctx.fillRect(0, 0, N, N);
    for (let i = 0; i < N; i++) {
      const s = x + (i + 0.5) / N;
      ctx.fillStyle = s < 1 ? c.green : s < 2 ? c.black : c.red;
      ctx.fillRect(i, 0, 1, N);
    }
    tex.needsUpdate = true;
  }

  return {
    sprite,
    show() { lastKey = -1; sprite.visible = true; },
    hide() { sprite.visible = false; },
    paint,
    dispose() { tex.dispose(); mat.dispose(); },
  };
}

export function createLegacyController({ delayHandle, bar, setSignalOut, getDelaySec }) {
  // MODEL PEMILIK (2026-12-11, versi final):
  //  • Kotak HIJAU = tempat menyimpan delay untuk keadaan ON.
  //  • Kotak MERAH = tempat menyimpan delay untuk keadaan OFF.
  //  • Delay sendiri TIDAK menyimpan apa pun; kaca hijau hanya PENANDA bahwa
  //    sinyal sudah diteruskan (output menyala).
  //
  // Dua mode pemakaian:
  //  A) LEVEL (input terus-menerus: lever/switch ON):
  //     ON  -> kotak hijau berjalan N detik -> output ON terus (kaca hijau).
  //     OFF -> kotak merah berjalan N detik -> output OFF   (kaca biru).
  //  B) PULSE (button, klik singkat ON lalu OFF):
  //     ON  -> kotak hijau N detik   (output ON di akhir)
  //     OFF -> kotak merah N detik   (output OFF di akhir)
  //     Karena keduanya antre, terasa 2×N (set 2 dtk => 4 dtk).
  //
  // Antrean: setiap SINYAL (naik maupun turun) diantrekan dan diproses satu-satu,
  // jadi tidak ada yang hilang walau datang saat kotak masih berjalan.
  let phase = 'idle';      // 'idle' | 'hold'
  let holdColor = null;    // 'green' (ON) | 'red' (OFF)
  let t = 0;
  let queue = [];          // antrean sinyal: true = ON, false = OFF
  let lastLevel = false;   // level sinyal terakhir yang diantrekan

  delayHandle.group.add(bar.sprite);

  function startHold(on) {
    phase = 'hold';
    holdColor = on ? 'green' : 'red';
    t = 0;
    // Kotak hijau mulai dari posisi hijau penuh (x=0); kotak merah mulai dari
    // posisi hitam penuh (x=1) supaya langsung bergerak ke merah.
    if (on) {
      bar.paint(0);
      delayHandle.setTint(null);           // kaca biru, output belum diteruskan
    } else {
      bar.paint(1);
      // Saat OFF: kaca hijau (penanda) tetap sampai delay merah selesai.
      delayHandle.setTint('green');
    }
    bar.show();
  }

  function finishHold() {
    const wasOn = holdColor === 'green';
    // ⚠️ BUG LOOP TERUKUR (laporan pemilik 2026-12-13 "beberapa detik lalu mati"):
    // dulu setSignalOut dipanggil SELAGI phase masih 'hold'. Gate membalas
    // sinyal baru, balasan itu masuk ANTREAN, lalu hold ditutup tanpa
    // memproses antrean itu (pengecekan queue terjadi sebelum balasan masuk).
    // Akibatnya controller macet: sinyal berikutnya hanya membalik lastLevel,
    // hold tidak pernah dimulai lagi -> loop mati setelah 1-2 putaran.
    // BENAR: tutup hold DULU (fase idle, holdColor null), BARU kirim level
    // keluar, lalu proses SELURUH antrean yang mungkin masuk sebagai balasan.
    phase = 'idle';
    t = 0;
    holdColor = null;
    bar.hide();
    if (wasOn) {
      delayHandle.setTint('green');        // penanda: sinyal sudah diteruskan
    } else {
      delayHandle.setTint(null);           // penanda hilang: kaca biru
    }
    setSignalOut(wasOn);                   // ON/OFF selesai -> level keluar
    // Proses antrean (termasuk balasan dari setSignalOut di atas).
    while (queue.length) {
      const next = queue.shift();
      lastLevel = next;
      startHold(next);
      if (phase === 'hold') break;          // hold baru sudah berjalan
    }
  }

  return {
    get phase() { return phase; },

    // Dipanggil dengan LEVEL sinyal (true/false). Edge dideteksi di sini.
    signal(on) {
      on = !!on;
      if (on === lastLevel) return;        // tidak ada perubahan level
      lastLevel = on;
      if (phase === 'idle') startHold(on);
      else queue.push(on);                 // sedang sibuk -> antre
    },

    // Alias lama: trigger() = sinyal ON (dipakai klik Delay).
    trigger() { this.signal(true); },

    update(dt) {
      if (phase !== 'hold') return;
      const N = Math.max(0.05, getDelaySec());
      t += dt;
      const frac = Math.min(1, t / N);
      if (holdColor === 'green') {
        // hijau penuh (x=0) -> hitam penuh (x=1)
        bar.paint(frac);
      } else {
        // hitam penuh (x=1) -> merah penuh (x=2)
        bar.paint(1 + frac);
      }
      if (t >= N) finishHold();
    },

    reset() {
      // Saat Legacy dimatikan / blok dihapus. Jangan kirim sinyal palsu.
      phase = 'idle';
      t = 0;
      queue = [];
      lastLevel = false;
      holdColor = null;
      bar.hide();
      delayHandle.setTint(null);
    },
  };
}
