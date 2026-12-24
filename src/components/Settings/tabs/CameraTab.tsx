// ============================================================
// components/Settings/tabs/CameraTab.tsx
// Minimal Audio & Mic tab: Live Mic Level, Sensitivity, Anti-Flicker Hold
// ============================================================

import { type FC } from 'react';
import { useAppStore } from '../../../store/useAppStore';

const CameraTab: FC = () => {
  const settings       = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const micLevel       = useAppStore((s) => s.micLevel);

  return (
    <div className="settings-content">
      <div className="settings-section">
        <div className="settings-section-title">Audio &amp; Mic</div>

        {/* Live Mic Level progress bar */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">🔊 Live Mic Level</span>
            <span
              className="slider-value"
              style={{ color: micLevel > settings.micSensitivity ? 'var(--success)' : 'var(--text-subtle)' }}
            >
              {micLevel}%
            </span>
          </div>
          <div className="metric-bar-bg" style={{ position: 'relative', height: 8, borderRadius: 4 }}>
            <div
              className="metric-bar"
              style={{
                height: '100%',
                borderRadius: 4,
                width: `${Math.min(100, micLevel)}%`,
                background: micLevel > settings.micSensitivity ? 'var(--success)' : 'var(--accent)',
                transition: 'width 0.05s ease',
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `${settings.micSensitivity}%`,
                width: 2,
                background: 'rgba(255,255,255,0.75)',
                zIndex: 2,
              }}
              title={`Threshold: ${settings.micSensitivity}%`}
            />
          </div>
        </div>

        {/* Mic Sensitivity Threshold */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">🎙️ Mic Sensitivity Threshold</span>
            <span className="slider-value">{settings.micSensitivity}%</span>
          </div>
          <input
            id="slider-mic-sensitivity"
            type="range"
            min={2}
            max={60}
            step={1}
            value={settings.micSensitivity}
            onChange={(e) => updateSettings({ micSensitivity: parseInt(e.target.value, 10) })}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-subtle)' }}>
            <span>Very Sensitive (2%)</span>
            <span>Loud Voice Only (60%)</span>
          </div>
        </div>

        {/* Anti-Flicker Hold Time */}
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">⏱️ Anti-Flicker Hold Time</span>
            <span className="slider-value">{settings.speakingHoldMs ?? 400} ms</span>
          </div>
          <input
            id="slider-speaking-hold"
            type="range"
            min={150}
            max={1000}
            step={50}
            value={settings.speakingHoldMs ?? 400}
            onChange={(e) => updateSettings({ speakingHoldMs: parseInt(e.target.value, 10) })}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-subtle)' }}>
            <span>Fast (150 ms)</span>
            <span>Steady / No Flicker (1000 ms)</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CameraTab;
