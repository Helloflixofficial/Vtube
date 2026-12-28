// ============================================================
// utils/characterFile.ts — Export / Import whole character
// Saves or loads one portable `.vtuber.json` file safely.
// ============================================================

import type { AppSettings, CharacterLayer } from '../types';
import { DEFAULT_MY_EYES, type MyEyesSettings } from '../types/eyes';

export interface CharacterFileBundle {
  format: 'png-vtuber-character';
  version: 1;
  exportedAt: string;
  character: {
    characterLayers: CharacterLayer[];
    myEyes?: MyEyesSettings;
    avatarScale: number;
    avatarOffsetX: number;
    avatarOffsetY: number;
    avatarOpacity: number;
    mirrorAvatar: boolean;
    backgroundColor: string;
    backgroundImage: string;
    backgroundImageFit: 'cover' | 'contain';
    windowCornerRadius: number;
    micSensitivity: number;
    speakingHoldMs: number;
    uiTheme?: 'light' | 'dark';
    micEnabled?: boolean;
    micDeviceId?: string;
    autoSaveEnabled?: boolean;
    lockPosition?: boolean;
    obsMode?: boolean;
    keepInsideScreen?: boolean;
  };
}

export function exportCharacterFile(settings: AppSettings, fileName = 'character.vtuber.json'): void {
  const bundle: CharacterFileBundle = {
    format: 'png-vtuber-character',
    version: 1,
    exportedAt: new Date().toISOString(),
    character: {
      characterLayers: settings.characterLayers ?? [],
      myEyes: settings.myEyes ?? DEFAULT_MY_EYES,
      avatarScale: settings.avatarScale ?? 1.0,
      avatarOffsetX: settings.avatarOffsetX ?? 0,
      avatarOffsetY: settings.avatarOffsetY ?? 0,
      avatarOpacity: settings.avatarOpacity ?? 100,
      mirrorAvatar: Boolean(settings.mirrorAvatar),
      backgroundColor: settings.backgroundColor ?? 'transparent',
      backgroundImage: settings.backgroundImage ?? '',
      backgroundImageFit: settings.backgroundImageFit ?? 'cover',
      windowCornerRadius: settings.windowCornerRadius ?? 4,
      micSensitivity: settings.micSensitivity ?? 15,
      speakingHoldMs: settings.speakingHoldMs ?? 240,
      uiTheme: settings.uiTheme ?? 'light',
      micEnabled: settings.micEnabled ?? true,
      micDeviceId: settings.micDeviceId ?? '',
      autoSaveEnabled: settings.autoSaveEnabled !== false,
      lockPosition: Boolean(settings.lockPosition),
      obsMode: Boolean(settings.obsMode),
      keepInsideScreen: settings.keepInsideScreen ?? true,
    },
  };

  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Release object URL after download starts to avoid leaking memory
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isValidLayer(value: unknown): value is CharacterLayer {
  if (!value || typeof value !== 'object') return false;
  const l = value as Record<string, unknown>;
  return (
    typeof l.id === 'string' &&
    typeof l.name === 'string' &&
    typeof l.type === 'string' &&
    typeof l.src === 'string' &&
    typeof l.enabled === 'boolean' &&
    typeof l.zIndex === 'number'
  );
}

export async function importCharacterFile(file: File): Promise<Partial<AppSettings>> {
  if (file.size === 0) {
    throw new Error('Selected file is empty.');
  }

  let parsed: unknown;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Invalid or corrupt JSON file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid character file format.');
  }

  const root = parsed as Partial<CharacterFileBundle>;
  if (root.format !== 'png-vtuber-character' || !root.character || typeof root.character !== 'object') {
    throw new Error('Not a PNG VTuber character export file.');
  }

  const c = root.character;
  if (!Array.isArray(c.characterLayers) || !c.characterLayers.every(isValidLayer)) {
    throw new Error('Character file contains invalid or corrupt layers.');
  }

  return {
    characterLayers: c.characterLayers,
    ...(c.myEyes && typeof c.myEyes === 'object'
      ? {
          myEyes: {
            ...DEFAULT_MY_EYES,
            ...c.myEyes,
            left: { ...DEFAULT_MY_EYES.left, ...(c.myEyes.left ?? {}) },
            right: { ...DEFAULT_MY_EYES.right, ...(c.myEyes.right ?? {}) },
          },
        }
      : {}),
    avatarScale: typeof c.avatarScale === 'number' && Number.isFinite(c.avatarScale) ? Math.min(5, Math.max(0.2, c.avatarScale)) : 1.0,
    avatarOffsetX: typeof c.avatarOffsetX === 'number' && Number.isFinite(c.avatarOffsetX) ? c.avatarOffsetX : 0,
    avatarOffsetY: typeof c.avatarOffsetY === 'number' && Number.isFinite(c.avatarOffsetY) ? c.avatarOffsetY : 0,
    avatarOpacity: typeof c.avatarOpacity === 'number' && Number.isFinite(c.avatarOpacity) ? Math.min(100, Math.max(10, c.avatarOpacity)) : 100,
    mirrorAvatar: Boolean(c.mirrorAvatar),
    backgroundColor: typeof c.backgroundColor === 'string' ? c.backgroundColor : 'transparent',
    backgroundImage: typeof c.backgroundImage === 'string' ? c.backgroundImage : '',
    backgroundImageFit: c.backgroundImageFit === 'contain' ? 'contain' : 'cover',
    windowCornerRadius: typeof c.windowCornerRadius === 'number' && Number.isFinite(c.windowCornerRadius) ? Math.min(50, Math.max(0, c.windowCornerRadius)) : 4,
    micSensitivity: typeof c.micSensitivity === 'number' && Number.isFinite(c.micSensitivity) ? Math.min(80, Math.max(1, c.micSensitivity)) : 15,
    speakingHoldMs: typeof c.speakingHoldMs === 'number' && Number.isFinite(c.speakingHoldMs) ? Math.min(1000, Math.max(100, c.speakingHoldMs)) : 240,
    ...(c.uiTheme === 'light' || c.uiTheme === 'dark' ? { uiTheme: c.uiTheme } : {}),
    ...(typeof c.micEnabled === 'boolean' ? { micEnabled: c.micEnabled } : {}),
    ...(typeof c.micDeviceId === 'string' ? { micDeviceId: c.micDeviceId } : {}),
    ...(typeof c.autoSaveEnabled === 'boolean' ? { autoSaveEnabled: c.autoSaveEnabled } : {}),
    ...(typeof c.lockPosition === 'boolean' ? { lockPosition: c.lockPosition } : {}),
    ...(typeof c.obsMode === 'boolean' ? { obsMode: c.obsMode } : {}),
    ...(typeof c.keepInsideScreen === 'boolean' ? { keepInsideScreen: c.keepInsideScreen } : {}),
  };
}
