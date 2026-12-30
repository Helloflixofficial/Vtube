// ============================================================
// components/Settings/tabs/CameraTab.tsx
// Clean Audio & Mic tab: Device Picker, Live Level, Threshold, Hold Time
// ============================================================

import { type FC, useState, useEffect, useCallback } from 'react';
import { useAppStore } from '../../../store/useAppStore';

const CameraTab: FC = () => {
  const settings       = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const micLevel       = useAppStore((s) => s.micLevel);
  const micError       = useAppStore((s) => s.micError);
  const speaking       = useAppStore((s) => s.speaking);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  const loadDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((d) => d.kind === 'audioinput'));
    } catch (err) {
      console.warn('[VTuber] Failed to enumerate audio devices:', err);
    }
  }, []);

  useEffect(() => {
    loadDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', loadDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', loadDevices);
    };
  }, [loadDevices]);

  return (
    <div className="settings-content">
      <div className="settings-section">
        <div className="settings-section-title">Audio &amp; Mic</div>

        <div className="settings-row">
          <div className="settings-row-icon">🎙️</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Microphone Active</span>
            <span className="settings-row-desc">Global shortcut: <strong>Ctrl + M</strong> anytime</span>
          </div>
          <label className="toggle-switch">
            <input
              id="chk-mic-enabled"
              type="checkbox"
              checked={settings.micEnabled}
              onChange={(e) => updateSettings({ micEnabled: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        {micError && (
          <div
            role="alert"
            style={{
              padding: '9px 12px',
              borderRadius: 12,
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.38)',
              color: 'var(--danger)',
              fontSize: 11,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            ⚠️ {micError}
          </div>
        )}

        {/* Input Microphone Selector */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">🎧 Input Microphone</span>
            <button
              type="button"
              onClick={loadDevices}
              style={{
                background: 'transparent',
                color: 'var(--accent-light)',
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: 6,
              }}
              title="Refresh microphone list"
            >
              ↻ Refresh
            </button>
          </div>
          <select
            id="sel-mic-device"
            value={settings.micDeviceId ?? ''}
            onChange={(e) => updateSettings({ micDeviceId: e.target.value })}
            style={{ width: '100%' }}
          >
            <option value="">System Default Microphone</option>
            {devices.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Microphone ${i + 1}`}
              </option>
            ))}
          </select>
        </div>

        {/* Live Mic Level bar (1:1 match with threshold line & mouth state) */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">🔊 Live Mic Level</span>
            <span
              className="slider-value"
              style={{ color: speaking ? 'var(--success)' : 'var(--text-subtle)' }}
            >
              {micLevel}% {speaking ? '• Talking' : ''}
            </span>
          </div>
          <div className="metric-bar-bg" style={{ position: 'relative', height: 10, borderRadius: 999 }}>
            <div
              className="metric-bar"
              style={{
                height: '100%',
                borderRadius: 999,
                width: `${Math.min(100, micLevel)}%`,
                background: speaking ? 'var(--success)' : 'var(--accent)',
                transition: 'width 0.04s linear',
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${Math.min(100, Math.max(0, settings.micSensitivity))}%`,
                width: 2,
                background: 'rgba(255,255,255,0.9)',
                zIndex: 2,
              }}
              title={`Threshold: ${settings.micSensitivity}%`}
            />
          </div>
        </div>

        {/* Mic Sensitivity Threshold */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">🎚️ Mic Sensitivity Threshold</span>
            <span className="slider-value">{settings.micSensitivity}%</span>
          </div>
          <input
            id="slider-mic-sensitivity"
            type="range"
            min={1}
            max={80}
            step={1}
            value={settings.micSensitivity}
            onChange={(e) => updateSettings({ micSensitivity: parseInt(e.target.value, 10) })}
          />
          <div className="slider-ticks">
            <span>Sensitive (1%)</span>
            <span>Loud Only (80%)</span>
          </div>
        </div>

        {/* Anti-Flicker Hold Time */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">⏱️ Anti-Flicker Hold Time</span>
            <span className="slider-value">{settings.speakingHoldMs ?? 240} ms</span>
          </div>
          <input
            id="slider-speaking-hold"
            type="range"
            min={100}
            max={1000}
            step={20}
            value={settings.speakingHoldMs ?? 240}
            onChange={(e) => updateSettings({ speakingHoldMs: parseInt(e.target.value, 10) })}
          />
          <div className="slider-ticks">
            <span>Fast (100 ms)</span>
            <span>Steady (1000 ms)</span>
          </div>
        </div>
      </div>

      {/* Optional Eye Movements (OFF by default to save CPU) */}
      <div className="settings-section">
        <div className="settings-section-title">Eyes Movements</div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">Eyes Movements</span>
            <span className="settings-row-desc">Follow your eyeballs with camera (off saves CPU)</span>
          </div>
          <label className="toggle-switch">
            <input
              id="chk-eyes-movements"
              type="checkbox"
              checked={Boolean(settings.eyesMovementsEnabled)}
              onChange={(e) => updateSettings({ eyesMovementsEnabled: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>
    </div>
  );
};

export default CameraTab;
