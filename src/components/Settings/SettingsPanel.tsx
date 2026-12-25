// ============================================================
// components/Settings/SettingsPanel.tsx — Responsive Sidebar
// Supports Light (default white/lavender) & Dark studio themes
// ============================================================

import { type FC } from 'react';
import { useAppStore } from '../../store/useAppStore';
import AvatarTab from './tabs/AvatarTab';
import CharacterBuilderTab from './tabs/CharacterBuilderTab';
import CameraTab from './tabs/CameraTab';
import AppearanceTab from './tabs/AppearanceTab';
import GeneralTab from './tabs/GeneralTab';

const TABS = [
  { id: 'avatar',     label: 'Simple',       icon: '🎭' },
  { id: 'character',  label: 'Character',    icon: '🧩' },
  { id: 'camera',     label: 'Audio & Mic',  icon: '🎙️' },
  { id: 'appearance', label: 'Theme',        icon: '🎨' },
  { id: 'general',    label: 'General',      icon: '⚙️' },
] as const;

const SettingsPanel: FC = () => {
  const settingsOpen    = useAppStore((s) => s.settingsOpen);
  const settingsTab     = useAppStore((s) => s.settingsTab);
  const settings        = useAppStore((s) => s.settings);
  const cameraActive    = useAppStore((s) => s.cameraActive);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const setSettingsTab  = useAppStore((s) => s.setSettingsTab);
  const updateSettings  = useAppStore((s) => s.updateSettings);

  if (!settingsOpen) return null;

  const isDark = (settings.uiTheme ?? 'light') === 'dark';

  const renderTab = () => {
    switch (settingsTab) {
      case 'avatar':     return <AvatarTab />;
      case 'character':  return <CharacterBuilderTab />;
      case 'camera':     return <CameraTab />;
      case 'appearance': return <AppearanceTab />;
      case 'general':    return <GeneralTab />;
    }
  };

  return (
    <div className="settings-overlay" id="settings-overlay">
      {/* Click backdrop to close */}
      <div
        className="settings-backdrop"
        id="settings-backdrop"
        onClick={() => setSettingsOpen(false)}
      />

      <aside className="settings-panel" id="settings-panel" aria-label="Settings sidebar">
        {/* Header */}
        <div className="settings-header">
          <div className="settings-header-left">
            <span className="settings-title">Settings</span>
            <span className="settings-status-badge">
              <span className="settings-status-dot" />
              {cameraActive || settings.micEnabled ? 'Connected' : 'Ready'}
            </span>
          </div>
          <div className="settings-header-actions">
            <label
              className="toggle-switch"
              title={isDark ? 'Switch to Light (White) Mode' : 'Switch to Dark Mode'}
            >
              <input
                id="chk-ui-theme"
                type="checkbox"
                checked={isDark}
                onChange={(e) => updateSettings({ uiTheme: e.target.checked ? 'dark' : 'light' })}
                aria-label="Toggle dark mode"
              />
              <span className="toggle-slider" />
            </label>
            <button
              id="settings-close-btn"
              className="settings-close-btn"
              onClick={() => setSettingsOpen(false)}
              title="Close settings"
              aria-label="Close settings"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Icon-above-label responsive tab strip */}
        <div className="settings-tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              id={`settings-tab-${tab.id}`}
              role="tab"
              aria-selected={settingsTab === tab.id}
              className={`settings-tab ${settingsTab === tab.id ? 'active' : ''}`}
              onClick={() => setSettingsTab(tab.id)}
            >
              <span className="tab-icon" aria-hidden="true">{tab.icon}</span>
              <span className="tab-label">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable tab body */}
        <div className="settings-body">
          {renderTab()}
        </div>

        {/* Footer */}
        <div className="settings-footer">
          <div className="version-info">
            PNG VTuber v0.1.0 · Auto-saved · {isDark ? 'Dark' : 'Light'} Mode
          </div>
        </div>
      </aside>
    </div>
  );
};

export default SettingsPanel;
