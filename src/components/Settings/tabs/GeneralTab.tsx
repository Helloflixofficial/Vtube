// ============================================================
// components/Settings/tabs/GeneralTab.tsx
// General tab: Window controls, Lock Position, OBS Output,
// and portable single-file Character Export / Import.
// ============================================================

import { type FC, useRef, useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useAppStore } from '../../../store/useAppStore';
import { exportCharacterFile, importCharacterFile } from '../../../utils/characterFile';

const GeneralTab: FC = () => {
  const isAlwaysOnTop    = useAppStore((s) => s.isAlwaysOnTop);
  const isHeadless       = useAppStore((s) => s.isHeadless);
  const settings         = useAppStore((s) => s.settings);
  const setIsAlwaysOnTop = useAppStore((s) => s.setIsAlwaysOnTop);
  const setIsHeadless    = useAppStore((s) => s.setIsHeadless);
  const updateSettings   = useAppStore((s) => s.updateSettings);
  const importInputRef   = useRef<HTMLInputElement>(null);
  const statusTimerRef   = useRef<number | undefined>(undefined);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== undefined) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current !== undefined) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const toggleAlwaysOnTop = async () => {
    const next = !isAlwaysOnTop;
    setIsAlwaysOnTop(next);
    try {
      await invoke('set_always_on_top', { value: next });
    } catch (err) {
      console.warn('[VTuber] Failed to toggle always-on-top:', err);
    }
  };

  const handleExport = () => {
    try {
      exportCharacterFile(settings);
      flashStatus('✅ Exported character.vtuber.json');
    } catch (err) {
      flashStatus(`⚠️ Export failed: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const patch = await importCharacterFile(file);
      updateSettings(patch);
      flashStatus(`✅ Imported ${patch.characterLayers?.length ?? 0} layers`);
    } catch (err) {
      flashStatus(`⚠️ ${err instanceof Error ? err.message : 'Import failed'}`);
    }
  };

  const obsMode = Boolean(settings.obsMode);

  return (
    <div className="settings-content">
      <div className="settings-section">
        <div className="settings-section-title">Window</div>

        <div className="settings-row">
          <div className="settings-row-icon">💾</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Auto-Save</span>
            <span className="settings-row-desc">Automatically save every setting &amp; edit</span>
          </div>
          <label className="toggle-switch" id="toggle-auto-save">
            <input
              type="checkbox"
              checked={settings.autoSaveEnabled !== false}
              onChange={(e) => updateSettings({ autoSaveEnabled: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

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
            <span className="settings-row-desc">Hide controls, show only avatar (H)</span>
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

        <div className="settings-row">
          <div className="settings-row-icon">{settings.lockPosition ? '🔒' : '🔓'}</div>
          <div className="settings-row-label">
            <span className="settings-row-title">Lock Position &amp; Scale</span>
            <span className="settings-row-desc">Prevent accidental drag, zoom, or reset</span>
          </div>
          <label className="toggle-switch" id="toggle-lock-position">
            <input
              type="checkbox"
              checked={Boolean(settings.lockPosition)}
              onChange={(e) => updateSettings({ lockPosition: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>
      </div>

      {/* OBS-ready clean character-only output */}
      <div className="settings-section">
        <div className="settings-section-title">OBS Output</div>

        <div className="settings-row">
          <div className="settings-row-icon">📺</div>
          <div className="settings-row-label">
            <span className="settings-row-title">OBS Character-Only Mode</span>
            <span className="settings-row-desc">Hides background image &amp; controls for Window Capture</span>
          </div>
          <label className="toggle-switch" id="toggle-obs-mode">
            <input
              type="checkbox"
              checked={obsMode}
              onChange={(e) => {
                const next = e.target.checked;
                updateSettings({ obsMode: next });
                if (next) setIsHeadless(true);
              }}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="settings-row settings-row-full">
          <div className="bg-fit-pills" style={{ width: '100%' }}>
            <button
              type="button"
              className={`fit-pill ${settings.backgroundColor === 'transparent' ? 'active' : ''}`}
              onClick={() => updateSettings({ backgroundColor: 'transparent', obsMode: true })}
            >
              Transparent
            </button>
            <button
              type="button"
              className={`fit-pill ${settings.backgroundColor === '#00ff00' ? 'active' : ''}`}
              onClick={() => updateSettings({ backgroundColor: '#00ff00', obsMode: true })}
            >
              Green Screen
            </button>
            <button
              type="button"
              className={`fit-pill ${!obsMode ? 'active' : ''}`}
              onClick={() => updateSettings({ obsMode: false })}
            >
              Show BG
            </button>
          </div>
        </div>
      </div>

      {/* Single-file Export / Import */}
      <div className="settings-section">
        <div className="settings-section-title">Character Backup (Auto-saved)</div>

        {statusMsg && (
          <div
            style={{
              padding: '7px 10px',
              borderRadius: 10,
              fontSize: 11,
              fontWeight: 600,
              background: 'var(--info-bg)',
              border: '1px solid var(--info-border)',
              color: 'var(--info-text)',
            }}
          >
            {statusMsg}
          </div>
        )}

        <div className="bg-image-btn-row">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,.vtuber.json,application/json"
            onChange={handleImport}
            style={{ display: 'none' }}
          />
          <button type="button" className="btn-ui-primary" onClick={handleExport}>
            Export Character
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, padding: '7px 12px', borderRadius: 10, fontSize: 11 }}
            onClick={() => importInputRef.current?.click()}
          >
            Import File
          </button>
        </div>
      </div>
    </div>
  );
};

export default GeneralTab;
