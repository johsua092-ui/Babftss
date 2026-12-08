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
import { useState } from 'react';
import { Check } from 'lucide-react';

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
