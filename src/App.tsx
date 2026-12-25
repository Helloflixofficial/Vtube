// ============================================================
// App.tsx — PNG VTuber main window
// ============================================================

import { type FC, useEffect, useCallback, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { useAppStore } from './store/useAppStore';
import { buildDefaultCharacterLayers } from './utils/compressImage';
import AvatarDisplay from './components/AvatarDisplay/AvatarDisplay';
import SettingsPanel from './components/Settings/SettingsPanel';
import './App.css';

const appWindow = getCurrentWindow();

const App: FC = () => {
  const faceDetected    = useAppStore((s) => s.faceDetected);
  const settingsOpen    = useAppStore((s) => s.settingsOpen);
  const isAlwaysOnTop   = useAppStore((s) => s.isAlwaysOnTop);
  const isHeadless      = useAppStore((s) => s.isHeadless);
  const settings        = useAppStore((s) => s.settings);
  const speaking        = useAppStore((s) => s.speaking);
  const trackingStatus  = useAppStore((s) => s.trackingStatus);
  const trackingError   = useAppStore((s) => s.trackingError);
  const setCameraActive   = useAppStore((s) => s.setCameraActive);
  const setSettingsOpen   = useAppStore((s) => s.setSettingsOpen);
  const setSettingsTab    = useAppStore((s) => s.setSettingsTab);
  const setExpression     = useAppStore((s) => s.setExpression);
  const setIsAlwaysOnTop  = useAppStore((s) => s.setIsAlwaysOnTop);
  const setIsHeadless     = useAppStore((s) => s.setIsHeadless);
  const updateSettings    = useAppStore((s) => s.updateSettings);
  const [isMaximized, setIsMaximized] = useState(false);
  const [micToast, setMicToast] = useState<string | null>(null);

  const flashMicToast = useCallback((enabled: boolean) => {
    setMicToast(enabled ? '🎙️ Mic On' : '🔇 Mic Muted');
    window.setTimeout(() => setMicToast(null), 1100);
  }, []);

  // ── Track window maximize state ─────────────────────────
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    appWindow.isMaximized().then(setIsMaximized).catch(() => {});
    appWindow.onResized(() => {
      appWindow.isMaximized().then(setIsMaximized).catch(() => {});
    }).then((fn) => { unlisten = fn; }).catch(() => {});
    return () => { unlisten?.(); };
  }, []);

  // ── Tray events from Rust ───────────────────────────────
  useEffect(() => {
    const unlisteners = [
      listen('tray-open-settings', () => setSettingsOpen(true)),
      listen<string>('tray-open-tab', (event) => {
        const tab = event.payload;
        if (tab === 'avatar' || tab === 'character' || tab === 'camera' || tab === 'appearance' || tab === 'general') {
          setSettingsTab(tab);
          setSettingsOpen(true);
        }
      }),
      listen('tray-toggle-always-top', () => {
        const next = !useAppStore.getState().isAlwaysOnTop;
        setIsAlwaysOnTop(next);
        invoke('set_always_on_top', { value: next });
      }),
      listen('tray-toggle-mic-mute', () => {
        const next = !useAppStore.getState().settings.micEnabled;
        updateSettings({ micEnabled: next });
        flashMicToast(next);
      }),
      listen<string>('tray-output-background', (event) => {
        updateSettings({ backgroundColor: event.payload });
      }),
    ];
    return () => {
      unlisteners.forEach((p) => {
        p.then((fn) => fn());
      });
    };
  }, [setSettingsOpen, setSettingsTab, setIsAlwaysOnTop, updateSettings]);

  // ── Restore last expression on startup (BongoCat option) ─
  useEffect(() => {
    const s = useAppStore.getState().settings;
    if (s.rememberLastExpression && s.lastExpression) {
      setExpression(s.lastExpression);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Auto-load default images on first launch only ────────
  useEffect(() => {
    const existing = useAppStore.getState().settings.characterLayers ?? [];
    const hasSavedImages = existing.some((l) => Boolean(l.src));
    if (hasSavedImages) return;

    const loadImages = async () => {
      try {
        const images = await invoke<[string, string][]>('load_default_images');
        if (images && images.length > 0) {
          const layers = await buildDefaultCharacterLayers(images);
          updateSettings({ characterLayers: layers });
          console.log(`✅ Auto-loaded ${layers.length} default images from vtube/images`);
        }
      } catch (err) {
        console.log('No default images found:', err);
      }
    };

    loadImages();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Keyboard shortcuts ──────────────────────────────────
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      const next = !useAppStore.getState().settings.micEnabled;
      updateSettings({ micEnabled: next });
      flashMicToast(next);
      return;
    }
    const s = useAppStore.getState();
    switch (e.key.toLowerCase()) {
      case 's': setSettingsOpen(!s.settingsOpen); break;
      case 'c': setCameraActive(!s.cameraActive); break;
      case 'r': setExpression('normal'); break;
      case 'h': setIsHeadless(!s.isHeadless); break;
      case 'escape': if (s.settingsOpen) setSettingsOpen(false); break;
    }
  }, [setSettingsOpen, setCameraActive, setExpression, setIsHeadless, updateSettings, flashMicToast]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // ── Window controls ─────────────────────────────────────
  const toggleAlwaysOnTop = async () => {
    const next = !isAlwaysOnTop;
    setIsAlwaysOnTop(next);
    await invoke('set_always_on_top', { value: next });
  };
  const handleMinimize       = () => appWindow.minimize();
  const handleToggleMaximize = async () => {
    try {
      const next = await invoke<boolean>('toggle_maximize_window');
      setIsMaximized(next);
    } catch (err) {
      console.warn('[VTuber] Failed to toggle maximize:', err);
    }
  };
  const handleHide           = () => invoke('hide_window');
  const handleClose          = () => invoke('exit_app');
  const handleStartDrag      = () => appWindow.startDragging();

  // ── Status pill text ────────────────────────────────────
  const statusText = (() => {
    switch (trackingStatus) {
      case 'requesting_camera': return 'Camera…';
      case 'loading_model':     return 'Loading AI…';
      case 'detecting':         return faceDetected ? 'Tracking' : 'No Face';
      case 'error':             return 'Error';
      default:                  return 'Offline';
    }
  })();

  const statusClass = (() => {
    if (trackingStatus === 'detecting' && faceDetected) return 'detected';
    if (trackingStatus === 'detecting') return 'on';
    if (trackingStatus === 'requesting_camera' || trackingStatus === 'loading_model') return 'loading';
    if (trackingStatus === 'error') return 'error';
    return 'off';
  })();

  const cornerRadiusPct = Math.min(50, Math.max(0, settings.windowCornerRadius ?? 4));

  return (
    <div
      id="app-root"
      data-theme={settings.uiTheme ?? 'light'}
      className={`app-root ${isHeadless ? 'headless' : ''} ${isMaximized ? 'maximized' : ''}`}
    >
      {/* ── Main Avatar Stage (colored/rounded box) ──── */}
      <div
        className="app-stage"
        style={{
          backgroundColor: settings.backgroundColor,
          backgroundImage: settings.backgroundImage ? `url(${settings.backgroundImage})` : undefined,
          backgroundSize: settings.backgroundImageFit ?? 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          borderRadius: isMaximized ? 0 : `${cornerRadiusPct}%`,
        }}
      >
        {!isHeadless && (
          <div className="top-drag-strip" onMouseDown={handleStartDrag} />
        )}

        {/* ── Headless drag handle ─────────────────────── */}
        {isHeadless && (
          <div className="headless-drag-handle" onMouseDown={handleStartDrag}>
            <button id="btn-exit-headless" className="headless-exit-btn"
              title="Exit headless mode (H)"
              onClick={() => setIsHeadless(false)}
              onMouseDown={(e) => e.stopPropagation()}>⬛</button>
          </div>
        )}

        {/* ── Avatar ──────────────────────────────────── */}
        <main className="avatar-section" id="avatar-section">
          <AvatarDisplay />
        </main>

        {micToast && (
          <div
            style={{
              position: 'absolute',
              top: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 45,
              padding: '5px 12px',
              borderRadius: 999,
              background: 'rgba(18, 20, 32, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 700,
              pointerEvents: 'none',
              backdropFilter: 'blur(10px)',
            }}
          >
            {micToast}
          </div>
        )}

        {/* ── Error Banner ─────────────────────────────── */}
        {trackingError && (
          <div className="perm-banner">
            <span className="perm-icon">⚠️</span>
            <div className="perm-text">
              <strong>Camera Error</strong>
              <span>{trackingError}</span>
            </div>
            <button
              id="btn-fix-camera"
              className="perm-fix-btn"
              onClick={() => {
                invoke('open_camera_settings');
                useAppStore.getState().setTrackingError(null);
              }}
            >
              Fix
            </button>
          </div>
        )}

        <SettingsPanel />
      </div>

      {/* ── Right-side attached outer gesture rail (always mounted to prevent resize jump) ── */}
      <aside
        className={`right-dock-outside ${isHeadless ? 'dock-hidden' : ''}`}
        id="app-titlebar"
        aria-label="Quick controls"
        aria-hidden={isHeadless}
      >
        <div className="right-dock">
            {/* Drag grip handle */}
            <div
              className="dock-drag-grip"
              onMouseDown={handleStartDrag}
              title="Drag window"
              aria-label="Drag window"
            >
              <span />
              <span />
            </div>

            {/* Camera (green) & Mic (blue) indicator dots */}
            <div className="dock-indicators">
              <button
                type="button"
                id="indicator-camera"
                className={`dock-dot-btn status-pill ${statusClass}`}
                title={`Camera: ${statusText} (click to toggle)`}
                onClick={() => setCameraActive(!useAppStore.getState().cameraActive)}
              >
                <span className="status-dot" />
              </button>
              <button
                type="button"
                id="indicator-mic"
                className="dock-dot-btn"
                title={settings.micEnabled ? (speaking ? 'Mic: Speaking (click to mute)' : 'Mic: On (click to mute)') : 'Mic: Off (click to unmute)'}
                onClick={() => updateSettings({ micEnabled: !useAppStore.getState().settings.micEnabled })}
              >
                <span
                  className="dock-mic-dot"
                  style={{
                    background: settings.micEnabled
                      ? (speaking ? '#38bdf8' : '#3b82f6')
                      : 'rgba(255, 255, 255, 0.3)',
                    boxShadow: settings.micEnabled
                      ? (speaking ? '0 0 8px #38bdf8, 0 0 12px rgba(56, 189, 248, 0.8)' : '0 0 6px #3b82f6')
                      : 'none',
                  }}
                />
              </button>
            </div>

            <div className="dock-divider" />

            {/* Action & window control icons */}
            <button
              id="btn-settings"
              className={`dock-btn ${settingsOpen ? 'active' : ''}`}
              title="Settings (S)"
              onClick={() => setSettingsOpen(!settingsOpen)}
            >⚙️</button>
            <button
              id="btn-pin"
              className={`dock-btn ${isAlwaysOnTop ? 'active' : ''}`}
              title="Always on Top"
              onClick={toggleAlwaysOnTop}
            >📌</button>
            <button
              id="btn-headless"
              className="dock-btn"
              title="Headless mode (H)"
              onClick={() => setIsHeadless(true)}
            >⬜</button>
            <button id="btn-hide-tray" className="dock-btn" title="Hide to tray" onClick={handleHide}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                <polyline points="7 11 12 16 17 11" />
                <line x1="12" y1="16" x2="12" y2="3.5" />
              </svg>
            </button>

            <div className="dock-divider" />

            <button id="btn-minimize" className="dock-btn" title="Minimize" onClick={handleMinimize}>
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                <line x1="1.5" y1="6" x2="10.5" y2="6" />
              </svg>
            </button>
            <button id="btn-maximize" className="dock-btn" title={isMaximized ? 'Restore Down' : 'Maximize'} onClick={handleToggleMaximize}>
              {isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <rect x="3.5" y="1.5" width="7" height="7" rx="0.6" />
                  <path d="M8.5 8.5v1.4a.6.6 0 0 1-.6.6H2.1a.6.6 0 0 1-.6-.6V4.1a.6.6 0 0 1 .6-.6h1.4" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <rect x="2" y="2" width="8" height="8" rx="0.8" />
                </svg>
              )}
            </button>
            <button id="btn-close" className="dock-btn dock-btn-close" title="Exit" onClick={handleClose}>
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                <line x1="2" y1="2" x2="10" y2="10" />
                <line x1="10" y1="2" x2="2" y2="10" />
              </svg>
            </button>
        </div>
      </aside>
    </div>
  );
};

export default App;
