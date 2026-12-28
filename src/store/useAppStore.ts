// ============================================================
// store/useAppStore.ts
// Global state with Auto-Save toggle, Manual Save, and
// bounded Undo / Redo history stack (safe for low-RAM PCs).
// ============================================================

import { create } from 'zustand';
import type { Expression, FaceMetrics, AppSettings } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { ZERO_EYE_METRICS, type LiveEyeMetrics } from '../types/eyes';

export type TrackingStatus =
  | 'idle'
  | 'requesting_camera'
  | 'loading_model'
  | 'detecting'
  | 'error';

const MAX_HISTORY = 20;

interface AppState {
  expression:        Expression;
  faceMetrics:       FaceMetrics;
  cameraActive:      boolean;
  faceDetected:      boolean;
  liveEyeMetrics:    LiveEyeMetrics;
  settingsOpen:      boolean;
  settingsTab:       'avatar' | 'character' | 'camera' | 'chat' | 'appearance' | 'general';
  isAlwaysOnTop:     boolean;
  isHeadless:        boolean;
  isSleeping:        boolean;
  settings:          AppSettings;
  historyPast:       AppSettings[];
  historyFuture:     AppSettings[];
  hasUnsavedChanges: boolean;
  trackingStatus:    TrackingStatus;
  trackingError:     string | null;
  micError:          string | null;
  speaking:          boolean;
  cameraSpeaking:    boolean;
  micSpeaking:       boolean;
  micLevel:          number;

  setExpression:     (e: Expression) => void;
  setFaceMetrics:    (m: FaceMetrics) => void;
  setCameraActive:   (v: boolean) => void;
  setFaceDetected:   (v: boolean) => void;
  setLiveEyeMetrics: (m: LiveEyeMetrics) => void;
  setSettingsOpen:   (v: boolean) => void;
  setSettingsTab:    (t: AppState['settingsTab']) => void;
  setIsAlwaysOnTop:  (v: boolean) => void;
  setIsHeadless:     (v: boolean) => void;
  setIsSleeping:     (v: boolean) => void;
  setTrackingStatus: (s: TrackingStatus) => void;
  setTrackingError:  (e: string | null) => void;
  setMicError:       (e: string | null) => void;
  setSpeaking:       (v: boolean) => void;
  setMicLevel:       (v: number) => void;
  updateSettings:    (patch: Partial<AppSettings>) => void;
  saveSettingsNow:   () => boolean;
  undoSettings:      () => boolean;
  redoSettings:      () => boolean;
  resetSettings:     () => void;
}

export function deriveExpression(m: FaceMetrics, s: AppSettings): Expression {
  if (!m.faceDetected) return 'normal';
  const t = s.sensitivity;
  if (m.mouthOpen > t.mouthOpen && m.surprise > t.surprise) return 'disturbed';
  if (m.smile > t.smile && m.squint > t.blinkThreshold) return 'happyTears';
  if (m.smile > t.smile) return 'happy';
  if (m.mouthOpen > t.mouthOpen && m.smile < 0.08) return 'disturbed';
  return 'normal';
}

// v11 includes bundled default avatar + background image
const SETTINGS_KEY = 'png-vtuber-settings-v11';

function loadSettings(): AppSettings {
  try {
    ['png-vtuber-settings-v10','png-vtuber-settings-v9','png-vtuber-settings-v8',
     'png-vtuber-settings-v7','png-vtuber-settings-v6','png-vtuber-settings-v5',
     'png-vtuber-settings-v4','png-vtuber-settings-v3','png-vtuber-settings-v2',
     'png-vtuber-settings'].forEach((k) => localStorage.removeItem(k));

    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        sensitivity: { ...DEFAULT_SETTINGS.sensitivity, ...parsed.sensitivity },
      };
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

function persist(s: AppSettings): boolean {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    return true;
  } catch (err) {
    console.warn('[VTuber] Failed to persist settings to localStorage:', err);
    return false;
  }
}

const ZERO_METRICS: FaceMetrics = {
  mouthOpen: 0, smile: 0, blinkLeft: 0,
  blinkRight: 0, surprise: 0, squint: 0, faceDetected: false,
};

let lastHistoryPushMs = 0;

export const useAppStore = create<AppState>((set, get) => ({
  expression:        'normal',
  faceMetrics:       ZERO_METRICS,
  cameraActive:      false,
  faceDetected:      false,
  liveEyeMetrics:    ZERO_EYE_METRICS,
  settingsOpen:      false,
  settingsTab:       'avatar',
  isAlwaysOnTop:     false,
  isHeadless:        true,
  isSleeping:        false,
  settings:          loadSettings(),
  historyPast:       [],
  historyFuture:     [],
  hasUnsavedChanges: false,
  trackingStatus:    'idle',
  trackingError:     null,
  micError:          null,
  speaking:          false,
  cameraSpeaking:    false,
  micSpeaking:       false,
  micLevel:          0,

  setExpression: (expression) => set({ expression }),

  setFaceMetrics: (metrics) => {
    const s = get().settings;
    const expression = deriveExpression(metrics, s);
    const cameraSpeaking = !!s.cameraMouthTrigger && metrics.faceDetected && (metrics.mouthOpen > s.sensitivity.mouthOpen);
    set({
      faceMetrics: metrics,
      faceDetected: metrics.faceDetected,
      expression,
      cameraSpeaking,
      speaking: cameraSpeaking || get().micSpeaking,
    });
  },

  setCameraActive:   (cameraActive) => set({ cameraActive }),
  setFaceDetected:   (faceDetected) => set({ faceDetected }),
  setLiveEyeMetrics: (liveEyeMetrics) => set({ liveEyeMetrics }),
  setSettingsOpen:   (settingsOpen) => set({ settingsOpen }),
  setSettingsTab:    (settingsTab) => set({ settingsTab }),
  setIsAlwaysOnTop:  (isAlwaysOnTop) => set({ isAlwaysOnTop }),
  setIsHeadless:     (isHeadless) => set({ isHeadless }),
  setIsSleeping:     (isSleeping) => set({ isSleeping }),
  setTrackingStatus: (trackingStatus) => set({ trackingStatus }),
  setTrackingError:  (trackingError) => set({ trackingError }),
  setMicError:       (micError) => set({ micError }),
  setSpeaking:       (micSpeaking) => set({ micSpeaking, speaking: get().cameraSpeaking || micSpeaking }),
  setMicLevel:       (micLevel) => set({ micLevel }),

  updateSettings: (patch) => {
    const state = get();
    const prev = state.settings;
    const updated: AppSettings = {
      ...prev,
      ...patch,
      sensitivity: patch.sensitivity
        ? { ...prev.sensitivity, ...patch.sensitivity }
        : prev.sensitivity,
    };

    // Coalesce rapid slider drags into one undo step (350 ms window)
    const now = Date.now();
    const shouldPushHistory = now - lastHistoryPushMs > 350;
    let nextPast = state.historyPast;
    if (shouldPushHistory) {
      nextPast = [...state.historyPast.slice(-(MAX_HISTORY - 1)), prev];
      lastHistoryPushMs = now;
    }

    const autoSave = updated.autoSaveEnabled !== false;
    const saved = autoSave ? persist(updated) : false;

    set({
      settings: updated,
      historyPast: nextPast,
      historyFuture: [],
      hasUnsavedChanges: autoSave ? !saved : true,
    });
  },

  saveSettingsNow: () => {
    const ok = persist(get().settings);
    if (ok) set({ hasUnsavedChanges: false });
    return ok;
  },

  undoSettings: () => {
    const state = get();
    if (state.historyPast.length === 0) return false;
    const previous = state.historyPast[state.historyPast.length - 1];
    const nextPast = state.historyPast.slice(0, -1);
    const nextFuture = [state.settings, ...state.historyFuture].slice(0, MAX_HISTORY);
    const autoSave = previous.autoSaveEnabled !== false;
    const saved = autoSave ? persist(previous) : false;
    set({
      settings: previous,
      historyPast: nextPast,
      historyFuture: nextFuture,
      hasUnsavedChanges: autoSave ? !saved : true,
    });
    return true;
  },

  redoSettings: () => {
    const state = get();
    if (state.historyFuture.length === 0) return false;
    const next = state.historyFuture[0];
    const nextFuture = state.historyFuture.slice(1);
    const nextPast = [...state.historyPast.slice(-(MAX_HISTORY - 1)), state.settings];
    const autoSave = next.autoSaveEnabled !== false;
    const saved = autoSave ? persist(next) : false;
    set({
      settings: next,
      historyPast: nextPast,
      historyFuture: nextFuture,
      hasUnsavedChanges: autoSave ? !saved : true,
    });
    return true;
  },

  resetSettings: () => {
    persist(DEFAULT_SETTINGS);
    set({
      settings: DEFAULT_SETTINGS,
      historyPast: [],
      historyFuture: [],
      hasUnsavedChanges: false,
    });
  },
}));
