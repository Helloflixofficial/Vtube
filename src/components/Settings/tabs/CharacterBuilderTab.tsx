// ============================================================
// CharacterBuilderTab.tsx — Advanced Character Builder Tab
// ============================================================

import { type FC } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import LayerEditor from '../../LayerEditor/LayerEditor';

const CharacterBuilderTab: FC = () => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const useAdvanced = settings.useAdvancedLayers ?? false;

  return (
    <div className="settings-content" style={{ padding: '16px 14px' }}>
      {/* Mode Toggle */}
      <div className="settings-section">
        <div className="settings-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '12px' }}>
          <div className="settings-row-label" style={{ width: '100%' }}>
            <div className="settings-row-title">🎭 Character Builder Mode</div>
            <div className="settings-row-desc">
              Build realistic 2D animated characters with multiple layers (body, head, eyes, mouth, hair, etc.)
            </div>
          </div>

          <label className="toggle-switch" style={{ marginLeft: 'auto' }}>
            <input
              type="checkbox"
              checked={useAdvanced}
              onChange={(e) => updateSettings({ useAdvancedLayers: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>

      {/* Info Box */}
      {!useAdvanced && (
        <div className="info-box">
          <span className="info-box-icon">💡</span>
          <div>
            <strong>Enable Character Builder</strong> to create realistic animated characters with separate layers for body parts, facial features, and accessories. Each layer can be positioned, scaled, and animated independently!
          </div>
        </div>
      )}

      {/* Layer Editor */}
      {useAdvanced && (
        <div style={{ marginTop: '12px' }}>
          <LayerEditor />
        </div>
      )}

      {/* Features List */}
      {!useAdvanced && (
        <div className="settings-section" style={{ marginTop: '20px' }}>
          <div className="settings-section-title">✨ Features</div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="info-box" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
              <span>👁️</span>
              <span><strong>Eye Tracking:</strong> Eyes follow your mouse cursor</span>
            </div>

            <div className="info-box" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
              <span>💬</span>
              <span><strong>Talking Animation:</strong> Mouth opens/closes when speaking</span>
            </div>

            <div className="info-box" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
              <span>🌊</span>
              <span><strong>Breathing Animation:</strong> Subtle breathing when idle</span>
            </div>

            <div className="info-box" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
              <span>🎨</span>
              <span><strong>Layer Properties:</strong> Position, scale, rotation, opacity per layer</span>
            </div>

            <div className="info-box" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
              <span>🔄</span>
              <span><strong>Layer Order:</strong> Arrange layers front-to-back for depth</span>
            </div>

            <div className="info-box" style={{ background: 'var(--card-bg)', border: '1px solid var(--glass-border)' }}>
              <span>📸</span>
              <span><strong>Unlimited Layers:</strong> Add as many parts as you need</span>
            </div>
          </div>
        </div>
      )}

      {/* Quick Start Guide */}
      {!useAdvanced && (
        <div className="settings-section" style={{ marginTop: '20px' }}>
          <div className="settings-section-title">🚀 Quick Start</div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px', color: 'var(--text)' }}>
            <div style={{ padding: '10px', background: 'var(--tab-track-bg)', borderRadius: '8px', borderLeft: '3px solid var(--accent)' }}>
              <strong>1. Enable Character Builder</strong> above
            </div>
            <div style={{ padding: '10px', background: 'var(--tab-track-bg)', borderRadius: '8px', borderLeft: '3px solid var(--accent)' }}>
              <strong>2. Upload images</strong> for each layer (body, head, eyes, etc.)
            </div>
            <div style={{ padding: '10px', background: 'var(--tab-track-bg)', borderRadius: '8px', borderLeft: '3px solid var(--accent)' }}>
              <strong>3. Position & arrange</strong> layers using the editor
            </div>
            <div style={{ padding: '10px', background: 'var(--tab-track-bg)', borderRadius: '8px', borderLeft: '3px solid var(--accent)' }}>
              <strong>4. Configure animations</strong> for realistic movement
            </div>
            <div style={{ padding: '10px', background: 'var(--tab-track-bg)', borderRadius: '8px', borderLeft: '3px solid var(--accent)' }}>
              <strong>5. Test with microphone</strong> to see your character talk!
            </div>
          </div>
        </div>
      )}

      {/* Pro Tips */}
      {useAdvanced && (
        <div className="settings-section" style={{ marginTop: '20px' }}>
          <div className="settings-section-title">💡 Pro Tips</div>

          <div className="info-box" style={{ fontSize: '11px', lineHeight: '1.6' }}>
            <span>🎯</span>
            <div>
              <ul style={{ margin: '4px 0', paddingLeft: '20px' }}>
                <li>Use transparent PNG images for each layer</li>
                <li>Keep eye pupils on a separate layer for tracking</li>
                <li>Create multiple mouth layers (closed, open, smile)</li>
                <li>Add blush as a low-opacity overlay layer</li>
                <li>Use separate front/back hair layers for depth</li>
                <li>Test animations with microphone speech</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CharacterBuilderTab;
