// ============================================================
// CharacterBuilderTab.tsx — Character Builder & My Eyes pages
// ============================================================

import { type FC, useState } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import LayerEditor from '../../LayerEditor/LayerEditor';
import MyEyesTab from './MyEyesTab';

const CharacterBuilderTab: FC = () => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [subTab, setSubTab] = useState<'layers' | 'eyes'>('layers');

  const useAdvanced = settings.useAdvancedLayers ?? false;

  return (
    <div className="settings-content" style={{ padding: '12px' }}>
      {/* Sub-navigation: Layers | My Eyes */}
      <div className="bg-fit-pills" style={{ marginBottom: 4 }}>
        <button
          type="button"
          className={`fit-pill ${subTab === 'layers' ? 'active' : ''}`}
          onClick={() => setSubTab('layers')}
        >
          🧩 Layers
        </button>
        <button
          type="button"
          className={`fit-pill ${subTab === 'eyes' ? 'active' : ''}`}
          onClick={() => setSubTab('eyes')}
        >
          👁️ My Eyes
        </button>
      </div>

      {subTab === 'eyes' ? (
        <MyEyesTab />
      ) : (
        <>
          <div className="settings-section">
            <div className="settings-row">
              <div className="settings-row-icon">🎭</div>
              <div className="settings-row-label">
                <div className="settings-row-title">Character Builder Mode</div>
                <div className="settings-row-desc">
                  Edit individual layers (body, head, eyes, mouth, hair, etc.)
                </div>
              </div>
              <label className="toggle-switch">
                <input
                  type="checkbox"
                  checked={useAdvanced}
                  onChange={(e) => updateSettings({ useAdvancedLayers: e.target.checked })}
                />
                <span className="toggle-slider" />
              </label>
            </div>
          </div>

          {!useAdvanced ? (
            <div className="info-box">
              <span>💡</span>
              <div>
                Turn on <strong>Character Builder Mode</strong> to adjust layer order, position, scale, rotation, opacity, and animations. Switch to <strong>My Eyes</strong> above for separate left/right eye parts, gaze tracking, and winks.
              </div>
            </div>
          ) : (
            <LayerEditor />
          )}
        </>
      )}
    </div>
  );
};

export default CharacterBuilderTab;
