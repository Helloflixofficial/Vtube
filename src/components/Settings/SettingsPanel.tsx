// ============================================================
// components/Settings/SettingsPanel.tsx — Left Responsive Sidebar
// Header: Undo/Redo, theme switch, close.
// Footer: Save, Undo, Redo, Export, Import (replaces version text).
// ============================================================

import { type FC, useRef, useState, useEffect } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { exportCharacterFile, importCharacterFile } from '../../utils/characterFile';
import AvatarTab from './tabs/AvatarTab';
import CharacterBuilderTab from './tabs/CharacterBuilderTab';
import CameraTab from './tabs/CameraTab';
import ChatSettingsTab from './tabs/ChatSettingsTab';
import AppearanceTab from './tabs/AppearanceTab';
import GeneralTab from './tabs/GeneralTab';

const TABS = [
  { id: 'avatar',     label: 'Simple',       icon: '🎭' },
  { id: 'character',  label: 'Character',    icon: '🧩' },
  { id: 'camera',     label: 'Audio & Mic',  icon: '🎙️' },
  { id: 'chat',       label: 'Chat',         icon: '💬' },
  { id: 'appearance', label: 'Theme',        icon: '🎨' },
  { id: 'general',    label: 'General',      icon: '⚙️' },
] as const;

const SettingsPanel: FC = () => {
  const settingsOpen      = useAppStore((s) => s.settingsOpen);
  const settingsTab       = useAppStore((s) => s.settingsTab);
  const settings          = useAppStore((s) => s.settings);
  const cameraActive      = useAppStore((s) => s.cameraActive);
  const historyPastLen    = useAppStore((s) => s.historyPast.length);
  const historyFutureLen  = useAppStore((s) => s.historyFuture.length);
  const hasUnsavedChanges = useAppStore((s) => s.hasUnsavedChanges);
  const setSettingsOpen   = useAppStore((s) => s.setSettingsOpen);
  const setSettingsTab    = useAppStore((s) => s.setSettingsTab);
  const updateSettings    = useAppStore((s) => s.updateSettings);
  const saveSettingsNow   = useAppStore((s) => s.saveSettingsNow);
  const undoSettings      = useAppStore((s) => s.undoSettings);
  const redoSettings      = useAppStore((s) => s.redoSettings);

  const importRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const [footerMsg, setFooterMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== undefined) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const flashMsg = (msg: string) => {
    setFooterMsg(msg);
    if (toastTimerRef.current !== undefined) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setFooterMsg(null), 2400);
  };

  if (!settingsOpen) return null;

  const isDark = (settings.uiTheme ?? 'light') === 'dark';

  const handleSave = () => {
    const ok = saveSettingsNow();
    flashMsg(ok ? '✅ Settings saved' : '⚠️ Save failed (storage full)');
  };

  const handleUndo = () => {
    if (undoSettings()) flashMsg('↶ Undone');
  };

  const handleRedo = () => {
    if (redoSettings()) flashMsg('↷ Redone');
  };

  const handleExport = () => {
    try {
      exportCharacterFile(settings, 'png-vtuber-settings.vtuber.json');
      flashMsg('✅ Exported settings');
    } catch (err) {
      flashMsg(`⚠️ ${err instanceof Error ? err.message : 'Export failed'}`);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const patch = await importCharacterFile(file);
      updateSettings(patch);
      saveSettingsNow();
      flashMsg(`✅ Imported (${patch.characterLayers?.length ?? 0} layers)`);
    } catch (err) {
      flashMsg(`⚠️ ${err instanceof Error ? err.message : 'Import failed'}`);
    }
  };

  const renderTab = () => {
    switch (settingsTab) {
      case 'avatar':     return <AvatarTab />;
      case 'character':  return <CharacterBuilderTab />;
      case 'camera':     return <CameraTab />;
      case 'chat':       return <ChatSettingsTab />;
      case 'appearance': return <AppearanceTab />;
      case 'general':    return <GeneralTab />;
    }
  };

  return (
    <div className="settings-overlay" id="settings-overlay">
      <div
        className="settings-backdrop"
        id="settings-backdrop"
        onClick={() => setSettingsOpen(false)}
      />

      <aside className="settings-panel" id="settings-panel" aria-label="Settings sidebar">
        {/* Header with Undo / Redo + Theme + Close */}
        <div className="settings-header">
          <div className="settings-header-left">
            <span className="settings-title">Settings</span>
            <span className="settings-status-badge">
              <span className="settings-status-dot" />
              {cameraActive || settings.micEnabled ? 'Active' : 'Ready'}
            </span>
          </div>
          <div className="settings-header-actions">
            <button
              type="button"
              className="btn-layer-mini"
              style={{ flex: 'none', width: 26, height: 26, padding: 0 }}
              disabled={historyPastLen === 0}
              onClick={handleUndo}
              title="Undo last setting change"
              aria-label="Undo"
            >
              ↶
            </button>
            <button
              type="button"
              className="btn-layer-mini"
              style={{ flex: 'none', width: 26, height: 26, padding: 0 }}
              disabled={historyFutureLen === 0}
              onClick={handleRedo}
              title="Redo setting change"
              aria-label="Redo"
            >
              ↷
            </button>
            <label
              className="toggle-switch"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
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

        {/* Footer action bar: Save, Undo, Redo, Export, Import */}
        <div className="settings-footer" style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '7px 10px' }}>
          {footerMsg && (
            <div style={{ fontSize: 10.5, fontWeight: 600, textAlign: 'center', color: 'var(--accent-light)' }}>
              {footerMsg}
            </div>
          )}
          <div style={{ display: 'flex', gap: 5, width: '100%' }}>
            <input
              ref={importRef}
              type="file"
              accept=".json,.vtuber.json,application/json"
              onChange={handleImport}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              id="btn-save-settings"
              className="btn-ui-primary"
              style={{ flex: 1.25, padding: '6px 8px', fontSize: 10.5 }}
              onClick={handleSave}
              title={hasUnsavedChanges ? 'Unsaved changes — click to save now' : 'All changes saved'}
            >
              {hasUnsavedChanges ? 'Save *' : 'Save'}
            </button>
            <button
              type="button"
              id="btn-undo-settings"
              className="btn-layer-mini"
              style={{ flex: 0.7, padding: '6px 6px', fontSize: 12 }}
              disabled={historyPastLen === 0}
              onClick={handleUndo}
              title="Undo"
              aria-label="Undo"
            >
              ↶
            </button>
            <button
              type="button"
              id="btn-redo-settings"
              className="btn-layer-mini"
              style={{ flex: 0.7, padding: '6px 6px', fontSize: 12 }}
              disabled={historyFutureLen === 0}
              onClick={handleRedo}
              title="Redo"
              aria-label="Redo"
            >
              ↷
            </button>
            <button
              type="button"
              id="btn-export-settings"
              className="btn-layer-mini"
              style={{ flex: 1, padding: '6px 6px', fontSize: 10.5 }}
              onClick={handleExport}
              title="Export all settings & character as one file"
            >
              Export
            </button>
            <button
              type="button"
              id="btn-import-settings"
              className="btn-layer-mini"
              style={{ flex: 1, padding: '6px 6px', fontSize: 10.5 }}
              onClick={() => importRef.current?.click()}
              title="Import settings & character from file"
            >
              Import
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};

export default SettingsPanel;
