// ============================================================
// components/Settings/tabs/AppearanceTab.tsx
// Theme tab: Background Image, Display Toggles, Sliders & Color Presets
// ============================================================

import { type FC, useRef } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import { compressImageFile } from '../../../utils/compressImage';

const BG_PRESETS = [
  { label: 'Transparent',  value: 'transparent', isTransparent: true },
  { label: 'Pure Black',   value: '#000000' },
  { label: 'Charcoal',     value: '#14151a' },
  { label: 'Deep Purple',  value: '#160d26' },
  { label: 'Navy',         value: '#0b152a' },
  { label: 'Green Chroma', value: '#00ff00' },
  { label: 'Blue Chroma',  value: '#0000ff' },
];

const AppearanceTab: FC = () => {
  const settings       = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const fileInputRef   = useRef<HTMLInputElement>(null);

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 1024, 0.85);
      updateSettings({ backgroundImage: compressed });
    } catch (err) {
      console.error('Failed to load background image:', err);
    }
  };

  const hasBgImage = Boolean(settings.backgroundImage);
  const bgFit = settings.backgroundImageFit ?? 'cover';

  return (
    <div className="settings-content">
      {/* Custom Background Image */}
      <div className="settings-section">
        <div className="settings-section-title">Background Image</div>

        <div className="bg-image-card">
          <div
            className="bg-image-preview"
            style={{
              backgroundColor: settings.backgroundColor === 'transparent' ? undefined : settings.backgroundColor,
              backgroundImage: hasBgImage
                ? `url(${settings.backgroundImage})`
                : 'repeating-conic-gradient(rgba(128,128,128,0.18) 0% 25%, transparent 0% 50%)',
              backgroundSize: hasBgImage ? bgFit : '12px 12px',
              backgroundPosition: 'center',
              backgroundRepeat: hasBgImage ? 'no-repeat' : 'repeat',
            }}
          >
            {!hasBgImage && <span className="bg-image-empty">🖼️ No image</span>}
          </div>

          <div className="bg-image-controls">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleBgUpload}
              style={{ display: 'none' }}
            />
            <div className="bg-image-btn-row">
              <button
                type="button"
                className="btn-ui-primary"
                onClick={() => fileInputRef.current?.click()}
              >
                {hasBgImage ? 'Change Image' : 'Upload Image'}
              </button>
              {hasBgImage && (
                <button
                  type="button"
                  className="btn-ui-danger"
                  onClick={() => updateSettings({ backgroundImage: '' })}
                  title="Remove background image"
                >
                  Clear
                </button>
              )}
            </div>

            {hasBgImage && (
              <div className="bg-fit-pills">
                <button
                  type="button"
                  className={`fit-pill ${bgFit === 'cover' ? 'active' : ''}`}
                  onClick={() => updateSettings({ backgroundImageFit: 'cover' })}
                >
                  Fill (Cover)
                </button>
                <button
                  type="button"
                  className={`fit-pill ${bgFit === 'contain' ? 'active' : ''}`}
                  onClick={() => updateSettings({ backgroundImageFit: 'contain' })}
                >
                  Fit (Contain)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Display Toggles & Sliders */}
      <div className="settings-section">
        <div className="settings-section-title">Display</div>

        <div className="settings-row">
          <div className="settings-row-icon">🪞</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Mirror Mode</span>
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
          <div className="settings-row-icon">📌</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Keep Inside Screen</span>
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
          <div className="slider-ticks">
            <span>Square (0%)</span>
            <span>Round (50%)</span>
          </div>
        </div>
      </div>

      {/* Presets Background Color */}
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
                    ? 'repeating-conic-gradient(#555 0% 25%, #888 0% 50%) 0 0 / 8px 8px'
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
              className="bg-color-picker"
            />
          </div>
          <span className="bg-current-code">
            Current: <code>{settings.backgroundColor}</code>
          </span>
        </div>
      </div>
    </div>
  );
};

export default AppearanceTab;
