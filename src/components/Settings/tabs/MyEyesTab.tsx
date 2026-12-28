// ============================================================
// components/Settings/tabs/MyEyesTab.tsx
// Character > My Eyes: Separate Left & Right eye parts,
// live preview, gaze tracking + calibrate, blink/auto-blink,
// wide/squint expressions, lightweight effects, reset.
// ============================================================

import { type FC, useRef, useState, useEffect } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import { compressImageFile } from '../../../utils/compressImage';
import { DEFAULT_MY_EYES, type EyePartKey, type MyEyesSettings } from '../../../types/eyes';
import EyePairRenderer from '../../AvatarDisplay/EyePairRenderer';

const PART_LABELS: { key: EyePartKey; label: string; hint: string }[] = [
  { key: 'sclera',     label: 'Eye White',          hint: 'Base & clip mask' },
  { key: 'iris',       label: 'Iris / Pupil',       hint: 'Moves with gaze' },
  { key: 'highlight',  label: 'Highlight',          hint: 'Catchlight shine' },
  { key: 'upperLid',   label: 'Upper Lid / Lashes', hint: 'Sits on top' },
  { key: 'closed',     label: 'Closed Eye',         hint: 'Shown on blink' },
  { key: 'halfClosed', label: 'Half-Closed (opt)',  hint: 'Blink transition' },
  { key: 'eyebrow',    label: 'Eyebrow',            hint: 'Lifts on wide eyes' },
];

const MyEyesTab: FC = () => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const live = useAppStore((s) => s.liveEyeMetrics);

  const eyes: MyEyesSettings = settings.myEyes ?? DEFAULT_MY_EYES;
  const [activeSide, setActiveSide] = useState<'left' | 'right'>('left');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const patchEyes = (patch: Partial<MyEyesSettings>) => {
    updateSettings({ myEyes: { ...eyes, ...patch } });
  };

  const uploadPart = (side: 'left' | 'right', part: EyePartKey) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/webp,image/jpeg';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFile(file, 1024, 0.88);
        if (eyes.linkEyes) {
          patchEyes({
            left: { ...eyes.left, [part]: compressed },
            right: { ...eyes.right, [part]: compressed },
          });
        } else {
          patchEyes({ [side]: { ...eyes[side], [part]: compressed } });
        }
        flash(`Updated ${part}`);
      } catch (err) {
        flash(`⚠️ ${err instanceof Error ? err.message : 'Invalid image'}`);
      }
    };
    input.click();
  };

  const removePart = (side: 'left' | 'right', part: EyePartKey) => {
    if (eyes.linkEyes) {
      patchEyes({
        left: { ...eyes.left, [part]: '' },
        right: { ...eyes.right, [part]: '' },
      });
    } else {
      patchEyes({ [side]: { ...eyes[side], [part]: '' } });
    }
  };

  const uploadOverlay = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/webp';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const compressed = await compressImageFile(file, 512, 0.88);
        patchEyes({ overlaySrc: compressed, overlayEnabled: true });
        flash('Overlay uploaded');
      } catch (err) {
        flash(`⚠️ ${err instanceof Error ? err.message : 'Invalid overlay image'}`);
      }
    };
    input.click();
  };

  const calibrateCenter = () => {
    const cx = (live.gazeLeftX + live.gazeRightX) * 0.5;
    const cy = (live.gazeLeftY + live.gazeRightY) * 0.5;
    patchEyes({ centerX: cx, centerY: cy });
    flash('Calibrated center gaze');
  };

  const sideParts = eyes[activeSide];
  const hasAnySeparate = Boolean(
    eyes.left.sclera || eyes.left.iris || eyes.right.sclera || eyes.right.iris
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Live Eye Preview */}
      <div
        style={{
          position: 'relative',
          height: 150,
          borderRadius: 16,
          overflow: 'hidden',
          background: 'repeating-conic-gradient(rgba(128,128,128,0.14) 0% 25%, transparent 0% 50%) 0 0 / 16px 16px',
          border: '1px solid var(--glass-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <EyePairRenderer settings={eyes} previewMode />
        {!hasAnySeparate && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: 12 }}>
            Upload eye parts below to preview live.<br />
            Single <strong>Eyes (Open)</strong> image keeps working until you enable this rig.
          </div>
        )}
      </div>

      {/* PNG Alignment Guide */}
      <div className="info-box" style={{ fontSize: 10.5 }}>
        <span>📐</span>
        <div>
          <strong>PNG Guide:</strong> Export all eye parts on the same transparent canvas size as your avatar
          (recommended <strong>1024×1024 PNG</strong>) so left/right eyes align automatically with zero offsets.
        </div>
      </div>

      {statusMsg && (
        <div style={{ padding: '6px 10px', borderRadius: 10, fontSize: 11, fontWeight: 600, background: 'var(--info-bg)', border: '1px solid var(--info-border)', color: 'var(--info-text)' }}>
          {statusMsg}
        </div>
      )}

      {/* Master toggles */}
      <div className="settings-section">
        <div className="settings-row">
          <div className="settings-row-icon">👁️</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Use Separate Eye Rig</span>
            <span className="settings-row-desc">OFF keeps your single Eyes (Open) image</span>
          </div>
          <label className="toggle-switch">
            <input type="checkbox" checked={eyes.enabled} onChange={(e) => patchEyes({ enabled: e.target.checked })} />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="settings-row">
          <div className="settings-row-icon">🔗</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Link Both Eyes</span>
            <span className="settings-row-desc">Upload/remove updates left &amp; right together</span>
          </div>
          <label className="toggle-switch">
            <input type="checkbox" checked={eyes.linkEyes} onChange={(e) => patchEyes({ linkEyes: e.target.checked })} />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>

      {/* Side switcher + parts list */}
      <div className="settings-section">
        <div className="settings-section-title">Eye Parts (Left &amp; Right)</div>
        {!eyes.linkEyes && (
          <div className="bg-fit-pills">
            <button type="button" className={`fit-pill ${activeSide === 'left' ? 'active' : ''}`} onClick={() => setActiveSide('left')}>
              Left Eye
            </button>
            <button type="button" className={`fit-pill ${activeSide === 'right' ? 'active' : ''}`} onClick={() => setActiveSide('right')}>
              Right Eye
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {PART_LABELS.map(({ key, label, hint }) => {
            const src = sideParts[key];
            return (
              <div key={key} className="settings-row" style={{ padding: '7px 10px' }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, overflow: 'hidden', background: 'var(--tab-track-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 12 }}>
                  {src ? <img src={src} alt={label} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : '·'}
                </div>
                <div className="settings-row-label">
                  <span className="settings-row-title" style={{ fontSize: 11.5 }}>{label}</span>
                  <span className="settings-row-desc" style={{ fontSize: 9.5 }}>{hint}</span>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" className="btn-layer-mini" onClick={() => uploadPart(activeSide, key)}>
                    {src ? 'Replace' : 'Upload'}
                  </button>
                  {src && (
                    <button type="button" className="btn-layer-mini danger" onClick={() => removePart(activeSide, key)}>
                      ×
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Gaze tracking */}
      <div className="settings-section">
        <div className="settings-section-title">Gaze Tracking</div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">Follow My Eyes</span>
            <span className="settings-row-desc">Active when Eye White + Iris are uploaded</span>
          </div>
          <label className="toggle-switch">
            <input type="checkbox" checked={eyes.gazeEnabled} onChange={(e) => patchEyes({ gazeEnabled: e.target.checked })} />
            <span className="toggle-slider" />
          </label>
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Range X</span><span className="slider-value">{eyes.rangeX}px</span></div>
          <input type="range" min={2} max={30} value={eyes.rangeX} onChange={(e) => patchEyes({ rangeX: Number(e.target.value) })} />
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Range Y</span><span className="slider-value">{eyes.rangeY}px</span></div>
          <input type="range" min={2} max={24} value={eyes.rangeY} onChange={(e) => patchEyes({ rangeY: Number(e.target.value) })} />
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Sensitivity</span><span className="slider-value">{eyes.sensitivity.toFixed(1)}×</span></div>
          <input type="range" min={0.3} max={2.5} step={0.1} value={eyes.sensitivity} onChange={(e) => patchEyes({ sensitivity: Number(e.target.value) })} />
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Smoothing</span><span className="slider-value">{Math.round(eyes.smoothing * 100)}%</span></div>
          <input type="range" min={0.1} max={0.9} step={0.05} value={eyes.smoothing} onChange={(e) => patchEyes({ smoothing: Number(e.target.value) })} />
        </div>
        <div className="bg-fit-pills">
          <button type="button" className={`fit-pill ${eyes.mirrorX ? 'active' : ''}`} onClick={() => patchEyes({ mirrorX: !eyes.mirrorX })}>Mirror X</button>
          <button type="button" className={`fit-pill ${eyes.invertY ? 'active' : ''}`} onClick={() => patchEyes({ invertY: !eyes.invertY })}>Invert Y</button>
          <button type="button" className="fit-pill" onClick={calibrateCenter}>Calibrate Center</button>
        </div>
      </div>

      {/* Blinking & Auto-blink */}
      <div className="settings-section">
        <div className="settings-section-title">Blinking &amp; Auto-Blink</div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Close Threshold</span><span className="slider-value">{eyes.closeThreshold.toFixed(2)}</span></div>
          <input type="range" min={0.15} max={0.7} step={0.02} value={eyes.closeThreshold} onChange={(e) => patchEyes({ closeThreshold: Number(e.target.value) })} />
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Open Threshold</span><span className="slider-value">{eyes.openThreshold.toFixed(2)}</span></div>
          <input type="range" min={0.08} max={0.55} step={0.02} value={eyes.openThreshold} onChange={(e) => patchEyes({ openThreshold: Number(e.target.value) })} />
        </div>
        <div className="bg-fit-pills">
          <button type="button" className={`fit-pill ${eyes.linkBlinks ? 'active' : ''}`} onClick={() => patchEyes({ linkBlinks: !eyes.linkBlinks })}>
            {eyes.linkBlinks ? 'Linked Blink' : 'Allow Winks'}
          </button>
          <button type="button" className={`fit-pill ${eyes.useHalfClosed ? 'active' : ''}`} onClick={() => patchEyes({ useHalfClosed: !eyes.useHalfClosed })}>
            Half-Closed Frame
          </button>
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Auto-Blink Interval</span><span className="slider-value">{eyes.autoMinSec}–{eyes.autoMaxSec}s</span></div>
          <input type="range" min={1} max={10} value={eyes.autoMinSec} onChange={(e) => patchEyes({ autoMinSec: Number(e.target.value), autoMaxSec: Math.max(Number(e.target.value) + 1, eyes.autoMaxSec) })} />
          <input type="range" min={2} max={15} value={eyes.autoMaxSec} onChange={(e) => patchEyes({ autoMaxSec: Math.max(eyes.autoMinSec + 1, Number(e.target.value)) })} />
        </div>
        <div className="slider-row">
          <div className="slider-header"><span className="slider-label">Blink Duration / Double-Blink</span><span className="slider-value">{eyes.autoDurationMs}ms · {Math.round(eyes.doubleBlinkChance * 100)}%</span></div>
          <input type="range" min={80} max={350} step={10} value={eyes.autoDurationMs} onChange={(e) => patchEyes({ autoDurationMs: Number(e.target.value) })} />
          <input type="range" min={0} max={1} step={0.05} value={eyes.doubleBlinkChance} onChange={(e) => patchEyes({ doubleBlinkChance: Number(e.target.value) })} />
        </div>
      </div>

      {/* Expressions */}
      <div className="settings-section">
        <div className="settings-section-title">Face Expressions</div>
        <div className="settings-row">
          <div className="settings-row-label"><span className="settings-row-title">Wide Eyes</span><span className="settings-row-desc">Lift brows &amp; widen on surprise</span></div>
          <label className="toggle-switch"><input type="checkbox" checked={eyes.wideEnabled} onChange={(e) => patchEyes({ wideEnabled: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        {eyes.wideEnabled && (
          <div className="slider-row">
            <div className="slider-header"><span className="slider-label">Wide Sensitivity</span><span className="slider-value">{Math.round(eyes.wideSensitivity * 100)}%</span></div>
            <input type="range" min={0.2} max={1} step={0.05} value={eyes.wideSensitivity} onChange={(e) => patchEyes({ wideSensitivity: Number(e.target.value) })} />
          </div>
        )}
        <div className="settings-row">
          <div className="settings-row-label"><span className="settings-row-title">Squint</span><span className="settings-row-desc">Softly narrow eyes when squinting</span></div>
          <label className="toggle-switch"><input type="checkbox" checked={eyes.squintEnabled} onChange={(e) => patchEyes({ squintEnabled: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        {eyes.squintEnabled && (
          <div className="slider-row">
            <div className="slider-header"><span className="slider-label">Squint Sensitivity</span><span className="slider-value">{Math.round(eyes.squintSensitivity * 100)}%</span></div>
            <input type="range" min={0.2} max={1} step={0.05} value={eyes.squintSensitivity} onChange={(e) => patchEyes({ squintSensitivity: Number(e.target.value) })} />
          </div>
        )}
      </div>

      {/* Effects (OFF by default) */}
      <div className="settings-section">
        <div className="settings-section-title">Eye Effects (OFF by default)</div>
        <div className="settings-row">
          <div className="settings-row-label"><span className="settings-row-title">Highlight Shimmer</span><span className="settings-row-desc">Gentle catchlight fade pulse</span></div>
          <label className="toggle-switch"><input type="checkbox" checked={eyes.shimmerEnabled} onChange={(e) => patchEyes({ shimmerEnabled: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        {eyes.shimmerEnabled && (
          <div className="slider-row">
            <div className="slider-header"><span className="slider-label">Shimmer Speed</span><span className="slider-value">{eyes.shimmerSpeed.toFixed(1)}×</span></div>
            <input type="range" min={0.5} max={3} step={0.1} value={eyes.shimmerSpeed} onChange={(e) => patchEyes({ shimmerSpeed: Number(e.target.value) })} />
          </div>
        )}
        <div className="settings-row">
          <div className="settings-row-label"><span className="settings-row-title">Pupil / Iris Pulse</span><span className="settings-row-desc">Subtle breathing scale inside iris</span></div>
          <label className="toggle-switch"><input type="checkbox" checked={eyes.pulseEnabled} onChange={(e) => patchEyes({ pulseEnabled: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        {eyes.pulseEnabled && (
          <div className="slider-row">
            <div className="slider-header"><span className="slider-label">Pulse Speed / Strength</span><span className="slider-value">{eyes.pulseSpeed.toFixed(1)}× · {Math.round(eyes.pulseStrength * 100)}%</span></div>
            <input type="range" min={0.5} max={3} step={0.1} value={eyes.pulseSpeed} onChange={(e) => patchEyes({ pulseSpeed: Number(e.target.value) })} />
            <input type="range" min={0.02} max={0.2} step={0.01} value={eyes.pulseStrength} onChange={(e) => patchEyes({ pulseStrength: Number(e.target.value) })} />
          </div>
        )}
        <div className="bg-fit-pills">
          <button type="button" className="fit-pill" onClick={uploadOverlay}>
            {eyes.overlaySrc ? 'Replace Clipped PNG Overlay' : 'Upload Clipped PNG Overlay'}
          </button>
          {eyes.overlaySrc && (
            <button type="button" className="btn-layer-mini danger" onClick={() => patchEyes({ overlaySrc: '', overlayEnabled: false })}>
              Remove
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        className="btn-secondary"
        onClick={() => {
          updateSettings({ myEyes: DEFAULT_MY_EYES });
          flash('Eyes reset to default');
        }}
      >
        Reset Eyes to Default
      </button>
    </div>
  );
};

export default MyEyesTab;
