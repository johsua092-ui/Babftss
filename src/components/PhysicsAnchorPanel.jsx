/**
 * PhysicsAnchorPanel.jsx — Panel "Property Options" untuk tool PROPERTY
 * ============================================================================
 * PERMINTAAN USER (2026-09-20, lanjutan):
 *   Panel Property berisi 3 tombol (dari atas ke bawah):
 *     1. "Anchor"    — default NYALA (terkunci, tidak bisa jatuh)
 *     2. "Collision" — default NYALA. Kalau dimatikan → block TEMBUS:
 *                      tidak bertumpuk, jatuh menembus lantai/block lain,
 *                      dan kalau masuk ke bawah tanah (void) → DIHAPUS.
 *     3. "Shadow"    — default NYALA. Kalau dimatikan → block tidak punya
 *                      bayangan sama sekali.
 *
 *  TAMBAHAN (permintaan user, belum ada ACC untuk commit):
 *   - Saat SELURUH blok di dunia dipilih (Select All) dan nilai campur
 *     (satu on, satu off), tombol centang menampilkan TRI-STATE: `?`.
 *   - Klik `?` → paksa SEMUA blok ke ON (serempak).
 *   - Klik ON → paksa SEMUA blok ke OFF serempak (dan sebaliknya).
 *   - Berlaku untuk Anchor, Collision, Shadow. Fisika tetap dijalankan
 *     per-blok lewat setPhysicsOption (anchor off → wakeBody → jatuh).
 *
 * DESAIN: source-code fidelity — nilai PERSIS dari design system repo.
 * ATURAN KONTRAK #74: panel ini = SEKSI EMBEDDED di dalam panel induk
 * (satu wilayah, satu background) — root-nya div KOLOM POLOS.
 * ATURAN KONTRAK #48: baris opsi dibangun REUSABLE (pola yang sama untuk
 * 3 tombol) supaya konsisten + mudah ditambah opsi baru.
 * ============================================================================
 */
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
// bab 324: aturan mode Gate (normalisasi, klik = pindah/toggle) = satu sumber
// kebenaran di modul Gate, BUKAN logika terpisah di panel.
import { normalizeGateMode, clickGateMode } from '../utils/nsiGate.js';

const ACCENT = '#f59e0b';
const ACCENT_GREEN = '#22C55E';   // aksen hijau terang (tombol Transparency)
const TEXT_SECONDARY = '#94a3b8';
const TEXT_PRIMARY = '#e2e8f0';
const MIXED_COLOR = '#94a3b8';    // abu-abu untuk tanda tanya tri-state

const PROP_GREEN = '#12B34A';   // hijau property (warna asli tool property)

/** Status tri-state: 'on' | 'off' | 'mixed'. */
function triState(values) {
  if (values.length === 0) return 'off';
  const allOn = values.every((v) => v !== false);
  const allOff = values.every((v) => v === false);
  if (allOn) return 'on';
  if (allOff) return 'off';
  return 'mixed';
}

/** Baca boolean dari userData dengan default ON (!== false). */
function readBool(block, field) {
  if (!block || !block.userData) return true;
  return block.userData[field] !== false;
}

// ── Tombol Select All (khusus Property Tool) ──────────────────────────────
// "Semuanya tanpa terkecuali" di dunia aktif — eksklusif Property Tool.
// Tidak ada marquee screen-space; pakai selection state asli (selectedBlocks).
function SelectAllButton({ onSelectAll }) {
  const [hover, setHover] = useState(false);
  const active = hover ? 'rgba(18,179,74,0.32)' : 'rgba(18,179,74,0.18)';
  return (
    <button
      type="button"
      onClick={() => onSelectAll && onSelectAll()}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '7px 9px', borderRadius: 9,
        cursor: 'pointer', textAlign: 'left', width: '100%',
        backgroundColor: active,
        border: '1px solid #12B34A',
        transition: 'all 0.15s ease',
      }}
    >
      <span style={{
        width: 16, height: 16, borderRadius: 4, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#12B34A', fontSize: 13, fontWeight: 900, lineHeight: 1,
      }}>✓</span>
      <span style={{
        fontFamily: 'Inter, sans-serif', fontSize: 12, fontWeight: 600,
        color: TEXT_PRIMARY,
      }}>Select All</span>
    </button>
  );
}

/**
 * Delay duration control (NSI L3 #45) untuk SATU atau BANYAK Delay terpilih.
 * Perintah pemilik 2026-12-13: bila banyak Delay terpilih, baris ini WAJIB
 * tetap muncul; status campuran ditampilkan "?"; menyimpan berlaku SERENTAK
 * ke semua Delay terpilih.
 */
function DelayDurationRow({ blocks, onChange, onMultiChange }) {
  const list = blocks || [];
  const nilai = list.map((b) => parseFloat((b && b.userData && b.userData.dl && b.userData.dl.delaySec) || 1));
  const sama = nilai.length > 0 && nilai.every((v) => v === nilai[0]);
  const nilaiTampil = sama ? nilai[0] : null;
  // tanda tangan stabil: berubah hanya bila blok/nilai berubah, BUKAN saat user
  // mengetik di modal (kalau tidak, ketikan langsung di-reset tiap render).
  const sig = list.map((b, i) => (b && b.uuid) + ':' + nilai[i]).join('|');
  const [showModal, setShowModal] = useState(false);
  const [localSec, setLocalSec] = useState(nilaiTampil == null ? '' : nilaiTampil);
  const [savedSec, setSavedSec] = useState(nilaiTampil);

  useEffect(() => {
    const v = sama ? nilai[0] : null;
    setLocalSec(v == null ? '' : v);
    setSavedSec(v);
  }, [sig]);

  const handleSave = () => {
    let v = parseFloat(localSec);
    // empty string, null, NaN, or < 0.05 -> clamp to 0.05
    if (isNaN(v) || localSec === '' || localSec === null || v < 0.05) v = 0.05;
    v = Math.max(0.05, Math.min(10, v));
    v = Math.round(v * 100) / 100;
    setLocalSec(v);
    setSavedSec(v);
    // SERENTAK ke semua Delay terpilih (aturan pemilik).
    if (onMultiChange && list.length > 1) onMultiChange('delaySec', v);
    else if (onChange && list[0]) onChange('delaySec', list[0], v);
    setShowModal(false);
    try {
      toast.success(list.length > 1
        ? `Delay time ${v.toFixed(2)} detik diset ke ${list.length} Delay`
        : `Delay time diset ke ${v.toFixed(2)} detik`);
    } catch (e) {}
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          padding: '7px 9px', borderRadius: 9, cursor: 'pointer', width: '100%',
          backgroundColor: 'rgba(30,41,59,0.5)', border: '1px solid rgba(216,168,63,0.35)',
          transition: 'all 0.15s ease',
        }}
      >
        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: 12, fontWeight: 600, color: TEXT_PRIMARY }}>
          Delay Time
        </span>
        {/* Nilai di area angka detik, RATA TENGAH (perintah pemilik 2026-12-13).
            Campur -> "???" supaya jelas bukan angka tertentu. */}
        <span style={{
          flex: 1, textAlign: 'center', padding: '0 10px', minWidth: 0,
          // "???" bergerombol rapat -> beri renggang antar tanda tanya
          // (perintah pemilik 2026-12-13: "kasih gap kanan kiri biar lega").
          letterSpacing: savedSec == null ? '0.35em' : 'normal',
          fontFamily: 'Orbitron, sans-serif', fontSize: 12, fontWeight: 700, color: '#D8A83F',
          whiteSpace: 'nowrap',
        }}>
          {savedSec == null ? '???' : savedSec.toFixed(2) + ' detik'}
        </span>
      </button>

      {showModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
        }} onClick={() => {}}>
          <div style={{
            backgroundColor: '#1e293b', padding: 20, borderRadius: 12, width: 280,
            border: '1px solid rgba(216,168,63,0.5)', display: 'flex', flexDirection: 'column', gap: 12,
            boxShadow: '0 10px 25px rgba(0,0,0,0.5)'
          }} onClick={e => e.stopPropagation()}>
            <style>{`input[type=number]::-webkit-outer-spin-button, input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }`}</style>
            <h3 style={{ margin: 0, color: TEXT_PRIMARY, fontFamily: 'Inter, sans-serif', fontSize: 14, fontWeight: 600 }}>
              Atur Delay Time
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input
                type="number"
                step="0.01"
                min="0.05"
                max="10"
                value={localSec}
                autoFocus
                onChange={(e) => setLocalSec(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); handleSave(); }
                  if (e.key === 'Escape') { e.preventDefault(); setShowModal(false); }
                }}
                style={{
                  padding: 8, borderRadius: 6, border: '1px solid rgba(148,163,184,0.3)',
                  backgroundColor: '#0f172a', color: TEXT_PRIMARY, fontFamily: 'Inter, sans-serif', fontSize: 14,
                  width: '100%', boxSizing: 'border-box', MozAppearance: 'textfield'
                }}
              />
              <input
                type="range"
                min="1"
                max="10"
                step="1"
                value={localSec}
                onChange={(e) => setLocalSec(parseFloat(e.target.value))}
                style={{ width: '100%', accentColor: '#D8A83F' }}
              />
            </div>
            <div style={{ fontFamily: 'Inter, sans-serif', fontSize: 10, lineHeight: 1.4, color: TEXT_SECONDARY }}>
              Min: 0.05 detik | Max: 10.00 detik
              {list.length > 1 && ' | Berlaku SERENTAK ke ' + list.length + ' Delay terpilih'}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button onClick={() => { setLocalSec(savedSec == null ? '' : savedSec); setShowModal(false); try { toast.info('Perubahan dibatalkan'); } catch (e) {} }} style={{ flex: 1, padding: '6px 12px', borderRadius: 6, border: 'none', backgroundColor: '#334155', color: TEXT_PRIMARY, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                Batal
              </button>
              <button onClick={handleSave} style={{ flex: 1, padding: '6px 12px', borderRadius: 6, border: 'none', backgroundColor: '#D8A83F', color: '#0e1420', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                Konfirmasi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Satu baris opsi (checkbox + label + hint) — reusable untuk semua opsi.
 * `state` = 'on' | 'off' | 'mixed'. Mixed tampilkan tanda tanya `?`.
 */
function OptionRow({ label, state, onToggle, hintOn, hintOff, hintMixed, accent = ACCENT }) {
  const [hover, setHover] = useState(false);
  const checked = state === 'on';
  const mixed = state === 'mixed';
  const hint = mixed ? (hintMixed || hintOff) : (checked ? hintOn : hintOff);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <button
        type="button"
        onClick={onToggle}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        aria-pressed={checked}
        aria-label={label}
        aria-mixed={mixed}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '7px 9px', borderRadius: 9,
          cursor: 'pointer', textAlign: 'left', width: '100%',
          backgroundColor: hover ? 'rgba(30,41,59,0.75)' : 'rgba(30,41,59,0.5)',
          border: mixed
            ? `1px solid ${hover ? 'rgba(148,163,184,0.45)' : 'rgba(148,163,184,0.25)'}`
            : `1px solid ${hover ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.18)'}`,
          transition: 'all 0.15s ease',
        }}
      >
        <span style={{
          width: 16, height: 16, borderRadius: 4, flexShrink: 0,
          backgroundColor: checked ? accent : mixed ? 'transparent' : 'rgba(148,163,184,0.22)',
          border: mixed ? 'none' : checked ? 'none' : '1px solid rgba(148,163,184,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'all 0.15s ease',
        }}>
          {checked && <Check size={12} color="#0e1420" strokeWidth={3.5} />}
          {mixed && <span style={{ color: MIXED_COLOR, fontSize: 12, fontWeight: 900, lineHeight: 1 }}>?</span>}
        </span>
        <span style={{
          fontFamily: 'Inter, sans-serif', fontSize: 12,
          fontWeight: checked ? 600 : mixed ? 600 : 500,
          color: checked ? TEXT_PRIMARY : mixed ? MIXED_COLOR : TEXT_SECONDARY,
        }}>
          {label}
        </span>
      </button>
      <div style={{
        fontFamily: 'Inter, sans-serif', fontSize: 10, lineHeight: 1.4,
        color: TEXT_SECONDARY, paddingLeft: 2,
      }}>
        {hint}
      </div>
    </div>
  );
}

export default function PhysicsAnchorPanel({
  targets = [],        // Array blok terpilih (bisa 0, 1, atau banyak)
  onChange,            // (kind, block, value) — untuk single target
  onMultiChange,       // (kind, value) — diterapkan ke semua targets
  onOpenTransparency,
  selectBox = true, onToggleSelectBox, onSelectAll,
}) {
  const hasTarget = targets && targets.length > 0;
  const single = hasTarget && targets.length === 1;
  const target = single ? targets[0] : null;

  // Baca status dari block (default semua NYALA — dibaca lewat `!== false`).
  // Tanpa useState: di-compute ulang setiap render dari userData target,
  // jadi tak ada setState di dalam render → tidak ada infinite loop.
  const anchorVals = hasTarget ? targets.map((b) => readBool(b, 'anchored')) : [true];
  const collisionVals = hasTarget ? targets.map((b) => readBool(b, 'noCollision') === false) : [true];
  const shadowVals = hasTarget ? targets.map((b) => readBool(b, 'noShadow') === false) : [true];

  const curAnchor = triState(anchorVals);
  const curCollision = triState(collisionVals);
  const curShadow = triState(shadowVals);

  // ── KHUSUS DELAY: opsi Legacy hanya untuk Delay yang terpilih. ──
  const delayTargets = hasTarget ? targets.filter((b) => b && b.userData && b.userData.isDelay) : [];
  const legacyVals = delayTargets.map((b) => !!(b.userData.dl && b.userData.dl.legacy));
  const curLegacy = delayTargets.length ? triState(legacyVals) : 'off';

  // ── KHUSUS DISPLAY (bab 325): tombol Additive. ──
  const displayTargets = hasTarget ? targets.filter((b) => b && b.userData && b.userData.isDisplay) : [];
  const additiveVals = displayTargets.map((b) => !!(b.userData.display && b.userData.display.additive));
  const curAdditive = displayTargets.length ? triState(additiveVals) : 'off';
  const toggleAdditive = () => {
    if (!displayTargets.length || !onMultiChange) return;
    const next = curAdditive === 'mixed' || curAdditive === 'off';
    displayTargets.forEach((b) => onMultiChange('displayAdditive', next));
  };

  // ── KHUSUS GATE (bab 324): 4 tombol AND/OR/XOR/NOT, urutan mengikat. ──
  // Aturan pemilik: AND/OR/XOR minimal satu selalu aktif (klik = PINDAH mode),
  // NOT hanya gabungan tambahan (tidak pernah berdiri sendiri).
  const gateTargets = hasTarget ? targets.filter((b) => b && b.userData && b.userData.isGate) : [];
  const gateModes = gateTargets.map((b) => normalizeGateMode(b.userData.gate));
  const gateOp = gateModes.length
    ? (gateModes.every((m) => m.op === gateModes[0].op) ? gateModes[0].op : 'mixed') : null;
  const gateNot = gateModes.length
    ? (gateModes.every((m) => m.not === gateModes[0].not) ? gateModes[0].not : 'mixed') : false;
  const clickGate = (which) => {
    if (!gateTargets.length || !onMultiChange) return;
    gateTargets.forEach((b) => {
      const next = clickGateMode(b.userData.gate, which);
      onMultiChange('gateMode', next);
    });
  };

  const hintAnchorMixed = 'Nilai campur — klik untuk paksa seluruhnya ANKOR ON.';
  const hintCollisionMixed = 'Nilai campur — klik untuk paksa seluruhnya TABRAKAN ON.';
  const hintShadowMixed = 'Nilai campur — klik untuk paksa seluruhnya BAYANGAN ON.';

  const toggleAnchor = () => {
    if (!hasTarget || !onMultiChange) return;
    // mixed → ON ; on → OFF ; off → ON (serempak ke semua target)
    const next = curAnchor === 'mixed' || curAnchor === 'off';
    targets.forEach((b) => onMultiChange('anchor', next));
  };
  const toggleCollision = () => {
    if (!hasTarget || !onMultiChange) return;
    const next = curCollision === 'mixed' || curCollision === 'off';
    targets.forEach((b) => onMultiChange('collision', next));
  };
  const toggleShadow = () => {
    if (!hasTarget || !onMultiChange) return;
    const next = curShadow === 'mixed' || curShadow === 'off';
    targets.forEach((b) => onMultiChange('shadow', next));
  };
  const toggleLegacy = () => {
    if (!delayTargets.length || !onMultiChange) return;
    const next = curLegacy === 'mixed' || curLegacy === 'off';
    delayTargets.forEach((b) => onMultiChange('legacy', next));
  };

  const transparencyPct = target && target.userData && typeof target.userData.transparencyPct === 'number'
    ? target.userData.transparencyPct : 0;

  // ── FIX P (bab 63): BELUM ADA BLOCK TERPILIH → HANYA SELECT BOX ──
  if (!hasTarget) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SelectAllButton onSelectAll={onSelectAll} />
        <div style={{
          fontFamily: 'Inter, sans-serif', fontSize: 10, lineHeight: 1.4,
          color: TEXT_SECONDARY, paddingLeft: 2,
        }}>
          Pilih semua blok di dunia aktif (khusus tool Property).
        </div>
        <OptionRow
          label="Select Box"
          state={selectBox ? 'on' : 'off'}
          onToggle={() => onToggleSelectBox && onToggleSelectBox()}
          accent={PROP_GREEN}
          hintOn="Select Box aktif — drag kiri = kotak pilih block."
          hintOff="Select Box nonaktif — semua tool ber-select-box ikut mati."
        />
      </div>
    );
  }

  return (
    // Seksi embedded: kolom polos, TANPA background/border/position sendiri.
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SelectAllButton onSelectAll={onSelectAll} />
        <div style={{
          fontFamily: 'Inter, sans-serif', fontSize: 10, lineHeight: 1.4,
          color: TEXT_SECONDARY, paddingLeft: 2,
        }}>
          Pilih semua blok di dunia aktif (khusus tool Property).
        </div>
        <OptionRow
          label="Anchor"
          state={curAnchor}
          onToggle={toggleAnchor}
          hintOn="Block terkunci — tidak bisa jatuh."
          hintOff="Anchor dilepas — block akan jatuh."
          hintMixed={hintAnchorMixed}
        />
        <OptionRow
          label="Collision"
          state={curCollision}
          onToggle={toggleCollision}
          hintOn="Block padat — bertumpuk normal."
          hintOff="Block tembus — jatuh menembus & hilang di bawah tanah."
          hintMixed={hintCollisionMixed}
        />
        <OptionRow
          label="Shadow"
          state={curShadow}
          onToggle={toggleShadow}
          hintOn="Block punya bayangan."
          hintOff="Block tidak punya bayangan."
          hintMixed={hintShadowMixed}
        />

        {/* Opsi khusus DELAY: muncul bila ada MINIMAL SATU Delay terpilih
            (multi-select boleh; opsi ini hanya milik Delay, bukan block lain). */}
        {delayTargets.length > 0 && (
          <OptionRow
            label="Legacy"
            state={curLegacy}
            onToggle={toggleLegacy}
            hintOn="Mode Legacy (merah) — kaca merah saat menangkap sinyal."
            hintOff="Mode kotak (default) — kotak geser hijau/hitam/merah, kaca hijau saat sinyal diteruskan."
            hintMixed="Nilai campur — klik untuk paksa seluruh Delay terpilih ke Legacy ON."
            accent="#D8A83F"
          />
        )}
        {/* Delay Time: muncul untuk SATU atau BANYAK Delay terpilih
            (perintah pemilik 2026-12-13: jangan hilang saat multi-select). */}
        {delayTargets.length > 0 && (
          <DelayDurationRow blocks={delayTargets} onChange={onChange} onMultiChange={onMultiChange} />
        )}

        {/* ── KHUSUS DISPLAY (bab 325): Additive ── */}
        {displayTargets.length > 0 && (
          <OptionRow
            label="Additive"
            state={curAdditive}
            onToggle={toggleAdditive}
            hintOn="Additive aktif — Display HITAM; selama sinyal ON ia menyalin warna sumber (campuran aditif), OFF langsung hitam."
            hintOff="Mode biasa — Display menyalin warna sumber sekali lalu permanen."
            hintMixed="Nilai campur — klik untuk paksa seluruh Display terpilih ke Additive ON."
            accent="#22C55E"
          />
        )}

        {/* ── KHUSUS GATE (bab 324): 4 tombol mode, URUTAN MENGIKAT ──
            AND, OR, XOR, NOT. AND/OR/XOR = PINDAH mode (minimal satu aktif,
            tidak bisa dicabut). NOT = gabungan tambahan (tidak pernah
            sendirian). Warna: hijau = aktif, abu = tidak aktif. */}
        {gateTargets.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{
              fontFamily: 'Inter, sans-serif', fontSize: 10, fontWeight: 700,
              letterSpacing: 0.8, color: TEXT_SECONDARY, paddingLeft: 2,
            }}>LOGIC MODE</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              {['AND', 'OR', 'XOR', 'NOT'].map((which) => {
                const aktif = which === 'NOT' ? gateNot === true : gateOp === which;
                const campur = which === 'NOT' ? gateNot === 'mixed' : gateOp === 'mixed';
                return (
                  <button
                    key={which}
                    type="button"
                    onClick={() => clickGate(which)}
                    aria-pressed={aktif}
                    aria-label={which}
                    style={{
                      padding: '7px 6px', borderRadius: 9, cursor: 'pointer',
                      fontFamily: 'Orbitron, sans-serif', fontSize: 11, fontWeight: 800,
                      letterSpacing: 0.6,
                      color: aktif ? '#0e1420' : (campur ? '#f59e0b' : TEXT_SECONDARY),
                      backgroundColor: aktif ? '#22C55E'
                        : (campur ? 'rgba(245,158,11,0.18)' : 'rgba(30,41,59,0.5)'),
                      border: `1px solid ${aktif ? '#22C55E'
                        : (campur ? 'rgba(245,158,11,0.5)' : 'rgba(148,163,184,0.25)')}`,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {which}
                  </button>
                );
              })}
            </div>
            <div style={{
              fontFamily: 'Inter, sans-serif', fontSize: 10, lineHeight: 1.4,
              color: TEXT_SECONDARY, paddingLeft: 2,
            }}>
              {gateOp === 'mixed' || gateNot === 'mixed'
                ? 'Nilai campur antar Gate terpilih — klik untuk menyeragamkan.'
                : `Mode: ${gateOp}${gateNot === true ? ' + NOT' : ''} (klik AND/OR/XOR = pindah, NOT = tambahan)`}
            </div>
          </div>
        )}

        {/* Transparency — BUKAN checkbox: tombol yang membuka jendela baru
            (pola tombol "+" panel Scale). Warna hijau tua (bukan oranye). */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <button
            type="button"
            onClick={() => onOpenTransparency && onOpenTransparency(target)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '7px 9px', borderRadius: 9,
              cursor: 'pointer', textAlign: 'left', width: '100%',
              backgroundColor: 'rgba(21,128,61,0.18)',
              border: '1px solid #15803D',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(21,128,61,0.32)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(21,128,61,0.18)'; }}
          >
            {/* Ikon tetes (hijau) menggantikan kotak centang — menandakan "buka jendela" */}
            <span style={{
              width: 16, height: 16, borderRadius: 4, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: ACCENT_GREEN, fontSize: 13, fontWeight: 900, lineHeight: 1,
            }}>%</span>
            <span style={{
              fontFamily: 'Inter, sans-serif', fontSize: 12, fontWeight: 600,
              color: TEXT_PRIMARY,
            }}>
              Transparency
            </span>
            {/* Nilai saat ini di kanan */}
            <span style={{
              marginLeft: 'auto', fontFamily: 'Orbitron, sans-serif',
              fontSize: 11, fontWeight: 700, color: ACCENT_GREEN,
              fontVariantNumeric: 'tabular-nums',
            }}>{transparencyPct}%</span>
          </button>
          <div style={{
            fontFamily: 'Inter, sans-serif', fontSize: 10, lineHeight: 1.4,
            color: TEXT_SECONDARY, paddingLeft: 2,
          }}>
            {transparencyPct === 0
              ? 'Block solid — klik untuk atur transparansi.'
              : `Block transparan ${transparencyPct}% — klik untuk ubah.`}
          </div>
        </div>

        {/* ── SELECT BOX (permintaan user bab 63): tepat DI BAWAH Transparency.
               Warna hijau property (#12B34A) — bukan oranye keluarga-5.
               Checkbox ini GLOBAL: kalau dicabut, SEMUA tool yang punya
               select box ikut tidak bisa memakainya. ── */}
        <OptionRow
          label="Select Box"
          state={selectBox ? 'on' : 'off'}
          onToggle={() => onToggleSelectBox && onToggleSelectBox()}
          accent={PROP_GREEN}
          hintOn="Select Box aktif — drag kiri = kotak pilih block."
          hintOff="Select Box nonaktif — semua tool ber-select-box ikut mati."
        />
      </div>
  );
}
