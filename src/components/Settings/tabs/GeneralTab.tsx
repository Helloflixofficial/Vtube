// ============================================================
// components/Settings/tabs/GeneralTab.tsx
// Clean Material/Neumorphic General tab: Always on Top & Headless Mode
// ============================================================

import { type FC } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useAppStore } from '../../../store/useAppStore';

const GeneralTab: FC = () => {
  const isAlwaysOnTop    = useAppStore((s) => s.isAlwaysOnTop);
  const isHeadless       = useAppStore((s) => s.isHeadless);
  const setIsAlwaysOnTop = useAppStore((s) => s.setIsAlwaysOnTop);
  const setIsHeadless    = useAppStore((s) => s.setIsHeadless);

  const toggleAlwaysOnTop = async () => {
    const next = !isAlwaysOnTop;
    setIsAlwaysOnTop(next);
    await invoke('set_always_on_top', { value: next });
  };

  return (
    <div className="settings-content">
      <div className="settings-section">
        <div className="settings-section-title">Window</div>

        <div className="settings-row">
          <div className="settings-row-icon">📌</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Always on Top</span>
            <span className="settings-row-desc">Keep avatar above other windows</span>
          </div>
          <label className="toggle-switch" id="toggle-always-on-top">
            <input type="checkbox" checked={isAlwaysOnTop} onChange={toggleAlwaysOnTop} />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="settings-row">
          <div className="settings-row-icon">⬜</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Headless Mode</span>
            <span className="settings-row-desc">Hide controls, show only avatar</span>
          </div>
          <label className="toggle-switch" id="toggle-headless">
            <input
              type="checkbox"
              checked={isHeadless}
              onChange={(e) => setIsHeadless(e.target.checked)}
            />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>
    </div>
  );
};

export default GeneralTab;
