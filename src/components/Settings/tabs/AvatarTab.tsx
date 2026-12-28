// Ultra-lightweight Avatar Grid - 2 Columns with Smart Defaults
import { type FC, useState, useEffect, useCallback, useRef } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import { invoke } from '@tauri-apps/api/core';
import { type CharacterLayer, DEFAULT_CHARACTER_LAYERS } from '../../../types';
import { compressImageFile } from '../../../utils/compressImage';

interface Slot {
  id: string;
  name: string;
  src: string;
  enabled: boolean;
}

const layersToSlots = (layers: CharacterLayer[]): Slot[] =>
  layers.map((layer) => ({
    id: layer.id,
    name: layer.name,
    src: layer.src,
    enabled: layer.enabled !== false,
  }));

const AvatarTab: FC = () => {
  const updateSettings = useAppStore((s) => s.updateSettings);
  const characterLayers = useAppStore((s) => s.settings.characterLayers);
  const [slots, setSlots] = useState<Slot[]>(() =>
    characterLayers && characterLayers.length > 0 ? layersToSlots(characterLayers) : []
  );
  const [loading] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const statusTimerRef = useRef<number | undefined>(undefined);
  const hasInitializedRef = useRef(false);

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current !== undefined) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2500);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== undefined) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  // Load defaults only once when no layers with images exist
  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    const existing = useAppStore.getState().settings.characterLayers ?? [];
    if (existing.length > 0 && existing.some((l) => Boolean(l.src))) {
      setSlots(layersToSlots(existing));
      return;
    }

    setSlots(layersToSlots(DEFAULT_CHARACTER_LAYERS));
    updateSettings({ characterLayers: DEFAULT_CHARACTER_LAYERS });
  }, [updateSettings]);

  // Keep slots synced if Character Builder edits/adds/reorders layers
  useEffect(() => {
    if (!hasInitializedRef.current || !characterLayers) return;
    setSlots((prev) => {
      const emptyDrafts = prev.filter((s) => !s.src && !characterLayers.some((l) => l.id === s.id));
      return [...layersToSlots(characterLayers), ...emptyDrafts];
    });
  }, [characterLayers]);

  const syncLayerUpdate = useCallback(
    (updater: (layers: CharacterLayer[]) => CharacterLayer[]) => {
      const current = useAppStore.getState().settings.characterLayers ?? [];
      updateSettings({ characterLayers: updater(current) });
    },
    [updateSettings]
  );

  const upload = async (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const compressed = await compressImageFile(file, 800, 0.85);
      const base64Body = compressed.split(',')[1];
      if (base64Body) {
        invoke('save_image', {
          fileName: `${id}-${Date.now()}.png`,
          imageData: base64Body,
        }).catch(() => {});
      }

      const targetSlot = slots.find((s) => s.id === id);
      setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, src: compressed } : s)));
      setBrokenIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });

      syncLayerUpdate((layers) => {
        const exists = layers.some((l) => l.id === id);
        if (exists) {
          return layers.map((l) => (l.id === id ? { ...l, src: compressed } : l));
        }
        const maxZ = layers.reduce((m, l) => Math.max(m, l.zIndex), 0);
        return [
          ...layers,
          {
            id,
            name: targetSlot?.name ?? 'Image',
            type: 'overlay',
            src: compressed,
            enabled: targetSlot?.enabled ?? true,
            opacity: 100,
            zIndex: maxZ + 10,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
            rotation: 0,
            flipX: false,
            flipY: false,
          },
        ];
      });
      flashStatus('Image updated & saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load image';
      console.error('Failed to process image:', err);
      flashStatus(`⚠️ ${msg}`);
    }
  };

  const rename = (id: string, rawName: string) => {
    const name = rawName.trim();
    setEditing(null);
    if (!name) return;

    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)));
    syncLayerUpdate((layers) => layers.map((l) => (l.id === id ? { ...l, name } : l)));
  };

  const remove = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
    syncLayerUpdate((layers) => layers.filter((l) => l.id !== id));
    flashStatus('Image removed');
  };

  const toggleVisibility = (id: string) => {
    const target = slots.find((s) => s.id === id);
    const nextEnabled = target ? !target.enabled : true;

    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: nextEnabled } : s)));
    syncLayerUpdate((layers) =>
      layers.map((l) => (l.id === id ? { ...l, enabled: nextEnabled } : l))
    );
  };

  const addSlot = () => {
    setSlots((prev) => [
      ...prev,
      {
        id: `slot-${Date.now()}`,
        name: `Image ${prev.length + 1}`,
        src: '',
        enabled: true,
      },
    ]);
  };

  const resetToDefaults = () => {
    setSlots(layersToSlots(DEFAULT_CHARACTER_LAYERS));
    updateSettings({
      characterLayers: DEFAULT_CHARACTER_LAYERS,
      backgroundImage: '/default-avatar/BG.webp',
      backgroundImageFit: 'cover',
    });
    flashStatus(`Reloaded ${DEFAULT_CHARACTER_LAYERS.length} default images + background`);
  };

  if (loading) {
    return (
      <div className="settings-content" style={{ padding: '40px', textAlign: 'center' }}>
        <div style={{ fontSize: '14px', color: 'var(--text)' }}>
          🎭 Loading your images...
        </div>
      </div>
    );
  }

  return (
    <div className="settings-content" style={{ padding: '12px' }}>
      <div className="info-box" style={{ marginBottom: '12px', fontSize: '11px' }}>
        <span>✨</span>
        <div>
          <strong>{slots.filter((s) => s.src).length} active images</strong> in your character.
          Click a name to rename, use 👁️ to toggle visibility, or switch to <strong>Character</strong> for full layer controls.
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            marginBottom: '10px',
            padding: '7px 10px',
            borderRadius: '8px',
            fontSize: '11px',
            fontWeight: 600,
            background: 'rgba(139, 92, 246, 0.14)',
            border: '1px solid var(--accent)',
            color: 'var(--text)',
          }}
        >
          {statusMsg}
        </div>
      )}

      <div className="img-grid">
        {slots.map((slot) => (
          <div key={slot.id} className="img-card">
            <div className="img-preview">
              {slot.src && !brokenIds[slot.id] ? (
                <img
                  src={slot.src}
                  alt={slot.name}
                  style={{ opacity: slot.enabled ? 1 : 0.3 }}
                  onError={() => {
                    console.warn('[AvatarTab] Missing or corrupt image:', slot.name);
                    setBrokenIds((prev) => ({ ...prev, [slot.id]: true }));
                  }}
                />
              ) : brokenIds[slot.id] ? (
                <div className="img-placeholder" title="Image missing or corrupt — upload a replacement">⚠️</div>
              ) : (
                <div className="img-placeholder">+</div>
              )}
            </div>
            <div className="img-info">
              {editing === slot.id ? (
                <input
                  type="text"
                  defaultValue={slot.name}
                  onBlur={(e) => rename(slot.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') rename(slot.id, e.currentTarget.value);
                    if (e.key === 'Escape') setEditing(null);
                  }}
                  autoFocus
                  className="img-name-input"
                />
              ) : (
                <div className="img-name" onClick={() => setEditing(slot.id)} title="Click to rename">
                  {slot.name}
                </div>
              )}
            </div>
            <div className="img-actions">
              {slot.src && (
                <button
                  className="btn-eye"
                  onClick={() => toggleVisibility(slot.id)}
                  title={slot.enabled ? 'Hide image' : 'Show image'}
                  style={{
                    opacity: slot.enabled ? 1 : 0.4,
                    textDecoration: slot.enabled ? 'none' : 'line-through',
                  }}
                >
                  👁️
                </button>
              )}
              <label className="btn-upload" title="Upload or replace image">
                📁
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => upload(slot.id, e)}
                  style={{ display: 'none' }}
                />
              </label>
              <button className="btn-remove" onClick={() => remove(slot.id)} title="Remove image">
                ×
              </button>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
        <button className="btn-secondary" onClick={addSlot} style={{ flex: 1 }}>
          + Add Slot
        </button>
        <button className="btn-secondary" onClick={resetToDefaults} style={{ flex: 1 }}>
          🔄 Reload Defaults
        </button>
      </div>
    </div>
  );
};

export default AvatarTab;
