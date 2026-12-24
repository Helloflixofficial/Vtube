// ============================================================
// components/Settings/tabs/AppearanceTab.tsx
// Minimal Theme tab: Mirror, Keep Inside Screen, Opacity,
// Corner Radius, and Background Color Presets
// ============================================================

import { type FC } from 'react';
import { useAppStore } from '../../../store/useAppStore';

const BG_PRESETS = [
  { label: 'Transparent',  value: 'transparent', isTransparent: true },
  { label: 'Pure Black',   value: '#000000' },
  { label: 'Dark',         value: '#07070e' },
  { label: 'Deep Purple',  value: '#0d0515' },
  { label: 'Navy',         value: '#050a18' },
  { label: 'Green Chroma', value: '#00ff00' },
  { label: 'Blue Chroma',  value: '#0000ff' },
];

const AppearanceTab: FC = () => {
  const settings       = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <div className="settings-content">
      <div className="settings-section">
        <div className="settings-section-title">Display</div>

        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">🪞 Mirror Mode</span>
            <span className="settings-row-desc">Flip your PNG avatar horizontally</span>
          </div>
          <label className="toggle-switch">
            <input
              id="chk-mirror-avatar"
              type="checkbox"
              checked={!!settings.mirrorAvatar}
              onChange={(e) => updateSettings({ mirrorAvatar: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">📌 Keep Inside Screen</span>
            <span className="settings-row-desc">Stops dragging avatar off-screen</span>
          </div>
          <label className="toggle-switch">
            <input
              id="chk-keep-inside"
              type="checkbox"
              checked={settings.keepInsideScreen ?? true}
              onChange={(e) => updateSettings({ keepInsideScreen: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">Opacity</span>
            <span className="slider-value">{settings.avatarOpacity ?? 100}%</span>
          </div>
          <input
            id="slider-avatar-opacity"
            type="range"
            min={10}
            max={100}
            step={1}
            value={settings.avatarOpacity ?? 100}
            onChange={(e) => updateSettings({ avatarOpacity: parseInt(e.target.value, 10) })}
          />
        </div>

        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">Corner Radius</span>
            <span className="slider-value">{settings.windowCornerRadius ?? 4}%</span>
          </div>
          <input
            id="slider-corner-radius"
            type="range"
            min={0}
            max={50}
            step={1}
            value={settings.windowCornerRadius ?? 4}
            onChange={(e) => updateSettings({ windowCornerRadius: parseInt(e.target.value, 10) })}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-subtle)' }}>
            <span>Square (0%)</span>
            <span>Round (50%)</span>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">Presets Background Color</div>

        <div className="settings-row settings-row-full">
          <div className="bg-swatches">
            {BG_PRESETS.map((p) => (
              <button
                key={p.value}
                id={`bg-swatch-${p.label.toLowerCase().replace(/\s+/g, '-')}`}
                className={`bg-swatch ${settings.backgroundColor === p.value ? 'selected' : ''}`}
                title={p.label}
                onClick={() => updateSettings({ backgroundColor: p.value })}
                style={{
                  background: p.isTransparent
                    ? 'repeating-conic-gradient(#333 0% 25%, #555 0% 50%) 0 0 / 8px 8px'
                    : p.value,
                }}
              />
            ))}
            <input
              id="bg-color-custom"
              type="color"
              title="Custom color"
              value={settings.backgroundColor === 'transparent' ? '#000000' : settings.backgroundColor}
              onChange={(e) => updateSettings({ backgroundColor: e.target.value })}
              style={{
                width: 30,
                height: 30,
                borderRadius: 7,
                border: '2px solid var(--glass-border)',
                background: 'none',
                cursor: 'pointer',
                padding: 2,
              }}
            />
          </div>
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            Current: <code style={{ fontSize: 9 }}>{settings.backgroundColor}</code>
          </span>
        </div>
      </div>
    </div>
  );
};

export default AppearanceTab;
