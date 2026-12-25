// ============================================================
// LayerEditor.tsx — Complete Lightweight Layer Editor
// Supports add/delete/duplicate/reorder, transforms, blend
// modes, per-layer animations, and compressed image uploads
// ============================================================

import { type FC, useState, memo, useCallback, useMemo } from 'react';
import { useAppStore } from '../../store/useAppStore';
import type { CharacterLayer, LayerType } from '../../types';
import { compressImageFile } from '../../utils/compressImage';
import './LayerEditor.css';

const LAYER_ICONS: Record<string, string> = {
  background: '🖼️', body: '🫁', neck: '🦴', head: '🗿', ears: '👂',
  hair_back: '💇', eyes_base: '👁️', eyes_pupils: '⚫', eyebrows: '〰️',
  nose: '👃', mouth_closed: '😐', mouth_open: '😮', blush: '💗',
  hair_front: '💇', accessories: '👓', effects: '✨', overlay: '📄',
};

const LAYER_TYPES: { value: LayerType; label: string }[] = [
  { value: 'background', label: 'Background' },
  { value: 'body', label: 'Body' },
  { value: 'neck', label: 'Neck' },
  { value: 'head', label: 'Head' },
  { value: 'ears', label: 'Ears' },
  { value: 'hair_back', label: 'Hair (Back)' },
  { value: 'eyes_base', label: 'Eyes Base' },
  { value: 'eyes_pupils', label: 'Eye Pupils' },
  { value: 'eyebrows', label: 'Eyebrows' },
  { value: 'nose', label: 'Nose' },
  { value: 'mouth_closed', label: 'Mouth (Closed)' },
  { value: 'mouth_open', label: 'Mouth (Open)' },
  { value: 'blush', label: 'Blush' },
  { value: 'hair_front', label: 'Hair (Front)' },
  { value: 'accessories', label: 'Accessories' },
  { value: 'effects', label: 'Effects' },
  { value: 'overlay', label: 'Overlay' },
];

const BLEND_MODES: NonNullable<CharacterLayer['blendMode']>[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
];

const LayerItem = memo(({
  layer,
  selected,
  onSelect,
  onToggleEnabled,
}: {
  layer: CharacterLayer;
  selected: boolean;
  onSelect: () => void;
  onToggleEnabled: () => void;
}) => (
  <div
    className={`layer-item ${selected ? 'selected' : ''} ${!layer.enabled ? 'disabled' : ''}`}
    onClick={onSelect}
  >
    <span className="layer-icon">{LAYER_ICONS[layer.type] || '📄'}</span>
    <div className="layer-info">
      <div className="layer-name">{layer.name}</div>
      <div className="layer-sub">z:{layer.zIndex}</div>
    </div>
    {layer.src && (
      <div className="layer-thumb">
        <img src={layer.src} alt="" />
      </div>
    )}
    <button
      type="button"
      className="layer-eye-btn"
      title={layer.enabled ? 'Hide layer' : 'Show layer'}
      onClick={(e) => {
        e.stopPropagation();
        onToggleEnabled();
      }}
    >
      {layer.enabled ? '👁️' : '🚫'}
    </button>
  </div>
));
LayerItem.displayName = 'LayerItem';

const LayerEditor: FC = () => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const layers = useMemo(() => settings.characterLayers ?? [], [settings.characterLayers]);
  const sortedLayers = useMemo(
    () => [...layers].sort((a, b) => b.zIndex - a.zIndex),
    [layers]
  );
  const selected = useMemo(
    () => layers.find((l) => l.id === selectedId) ?? null,
    [layers, selectedId]
  );

  const updateLayer = useCallback(
    (id: string, updates: Partial<CharacterLayer>) => {
      updateSettings({
        characterLayers: layers.map((l) => (l.id === id ? { ...l, ...updates } : l)),
      });
    },
    [layers, updateSettings]
  );

  const handleUpload = useCallback(
    async (id: string) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        try {
          const compressed = await compressImageFile(file, 1024, 0.85);
          updateLayer(id, { src: compressed });
        } catch (err) {
          console.error('Failed to compress layer image:', err);
        }
      };
      input.click();
    },
    [updateLayer]
  );

  const handleAddLayer = useCallback(() => {
    const maxZ = layers.reduce((m, l) => Math.max(m, l.zIndex), 0);
    const id = `layer-${Date.now()}`;
    const newLayer: CharacterLayer = {
      id,
      name: `New Layer ${layers.length + 1}`,
      type: 'overlay',
      src: '',
      enabled: true,
      opacity: 100,
      zIndex: maxZ + 10,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
    };
    updateSettings({ characterLayers: [...layers, newLayer] });
    setSelectedId(id);
  }, [layers, updateSettings]);

  const handleDuplicate = useCallback(
    (layer: CharacterLayer) => {
      const id = `layer-${Date.now()}`;
      const copy: CharacterLayer = {
        ...layer,
        id,
        name: `${layer.name} (Copy)`,
        zIndex: layer.zIndex + 1,
      };
      updateSettings({ characterLayers: [...layers, copy] });
      setSelectedId(id);
    },
    [layers, updateSettings]
  );

  const handleDelete = useCallback(
    (id: string) => {
      updateSettings({ characterLayers: layers.filter((l) => l.id !== id) });
      setSelectedId((prev) => (prev === id ? null : prev));
    },
    [layers, updateSettings]
  );

  const handleMove = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const idx = sortedLayers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= sortedLayers.length) return;

      const reordered = [...sortedLayers];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);

      // Reassign clean descending zIndex values (top item = highest zIndex)
      const count = reordered.length;
      const updated = reordered.map((l, i) => ({
        ...l,
        zIndex: (count - i) * 10,
      }));
      updateSettings({ characterLayers: updated });
    },
    [sortedLayers, updateSettings]
  );

  const selectedIndex = selected ? sortedLayers.findIndex((l) => l.id === selected.id) : -1;

  return (
    <div className="layer-editor">
      {/* Left: Layer List */}
      <div className="layer-list-pane">
        <div className="layer-list-header">
          <span>Layers ({layers.length})</span>
          <button type="button" className="btn-layer-mini" onClick={handleAddLayer} title="Add custom layer">
            + Add
          </button>
        </div>

        <div className="layer-list">
          {sortedLayers.length === 0 && (
            <div className="layer-empty">No layers yet. Click <strong>+ Add</strong> to create one.</div>
          )}
          {sortedLayers.map((l) => (
            <LayerItem
              key={l.id}
              layer={l}
              selected={selectedId === l.id}
              onSelect={() => setSelectedId(l.id)}
              onToggleEnabled={() => updateLayer(l.id, { enabled: !l.enabled })}
            />
          ))}
        </div>
      </div>

      {/* Right: Properties Panel */}
      <div className="layer-props">
        {!selected ? (
          <div className="layer-empty">Select a layer to edit its image, transform, and animations.</div>
        ) : (
          <>
            <div className="layer-actions-bar">
              <button
                type="button"
                className="btn-layer-mini"
                disabled={selectedIndex <= 0}
                onClick={() => handleMove(selected.id, 'up')}
                title="Move layer forward"
              >
                ↑
              </button>
              <button
                type="button"
                className="btn-layer-mini"
                disabled={selectedIndex === -1 || selectedIndex >= sortedLayers.length - 1}
                onClick={() => handleMove(selected.id, 'down')}
                title="Move layer backward"
              >
                ↓
              </button>
              <button
                type="button"
                className="btn-layer-mini"
                onClick={() => handleDuplicate(selected)}
                title="Duplicate layer"
              >
                ⧉
              </button>
              <button
                type="button"
                className="btn-layer-mini danger"
                onClick={() => handleDelete(selected.id)}
                title="Delete layer"
              >
                🗑
              </button>
            </div>

            <label>
              <span>Name</span>
              <input
                type="text"
                className="layer-text-input"
                value={selected.name}
                onChange={(e) => updateLayer(selected.id, { name: e.target.value })}
              />
            </label>

            <label>
              <span>Type</span>
              <select
                className="layer-select"
                value={selected.type}
                onChange={(e) => updateLayer(selected.id, { type: e.target.value as LayerType })}
              >
                {LAYER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>

            <button type="button" className="btn-upload" onClick={() => handleUpload(selected.id)}>
              {selected.src ? '🖼️ Change Image' : '📁 Upload Image'}
            </button>

            <label>
              <span>Opacity: {selected.opacity}%</span>
              <input
                type="range"
                min="0"
                max="100"
                value={selected.opacity}
                onChange={(e) => updateLayer(selected.id, { opacity: Number(e.target.value) })}
              />
            </label>

            <label>
              <span>Scale: {selected.scale.toFixed(2)}x</span>
              <input
                type="range"
                min="0.1"
                max="3"
                step="0.05"
                value={selected.scale}
                onChange={(e) => updateLayer(selected.id, { scale: Number(e.target.value) })}
              />
            </label>

            <label>
              <span>Offset X: {selected.offsetX}px</span>
              <input
                type="range"
                min="-300"
                max="300"
                value={selected.offsetX}
                onChange={(e) => updateLayer(selected.id, { offsetX: Number(e.target.value) })}
              />
            </label>

            <label>
              <span>Offset Y: {selected.offsetY}px</span>
              <input
                type="range"
                min="-300"
                max="300"
                value={selected.offsetY}
                onChange={(e) => updateLayer(selected.id, { offsetY: Number(e.target.value) })}
              />
            </label>

            <label>
              <span>Rotation: {selected.rotation}°</span>
              <input
                type="range"
                min="-180"
                max="180"
                value={selected.rotation}
                onChange={(e) => updateLayer(selected.id, { rotation: Number(e.target.value) })}
              />
            </label>

            <label>
              <span>Blend Mode</span>
              <select
                className="layer-select"
                value={selected.blendMode ?? 'normal'}
                onChange={(e) =>
                  updateLayer(selected.id, {
                    blendMode: e.target.value as NonNullable<CharacterLayer['blendMode']>,
                  })
                }
              >
                {BLEND_MODES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>

            <div className="layer-toggle-grid">
              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={selected.enabled}
                  onChange={(e) => updateLayer(selected.id, { enabled: e.target.checked })}
                />
                <span>Enabled</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={selected.flipX}
                  onChange={(e) => updateLayer(selected.id, { flipX: e.target.checked })}
                />
                <span>Flip H</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={selected.flipY}
                  onChange={(e) => updateLayer(selected.id, { flipY: e.target.checked })}
                />
                <span>Flip V</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.showWhenTalking)}
                  onChange={(e) =>
                    updateLayer(selected.id, {
                      showWhenTalking: e.target.checked,
                      hideWhenTalking: e.target.checked ? false : selected.hideWhenTalking,
                    })
                  }
                />
                <span>Talking Only</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.hideWhenTalking)}
                  onChange={(e) =>
                    updateLayer(selected.id, {
                      hideWhenTalking: e.target.checked,
                      showWhenTalking: e.target.checked ? false : selected.showWhenTalking,
                    })
                  }
                />
                <span>Hide Talking</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.animateOnBlink)}
                  onChange={(e) => updateLayer(selected.id, { animateOnBlink: e.target.checked })}
                />
                <span>Blink Swap</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.breatheIdle)}
                  onChange={(e) => updateLayer(selected.id, { breatheIdle: e.target.checked })}
                />
                <span>Breathe Idle</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.bobWhenTalking)}
                  onChange={(e) => updateLayer(selected.id, { bobWhenTalking: e.target.checked })}
                />
                <span>Talk Bob</span>
              </label>

              <label className="layer-check">
                <input
                  type="checkbox"
                  checked={Boolean(selected.trackEyes)}
                  onChange={(e) => updateLayer(selected.id, { trackEyes: e.target.checked })}
                />
                <span>Track Eyes</span>
              </label>
            </div>

            {selected.bobWhenTalking && (
              <label>
                <span>Bob Amount: {selected.bobAmount ?? 3}px</span>
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={selected.bobAmount ?? 3}
                  onChange={(e) => updateLayer(selected.id, { bobAmount: Number(e.target.value) })}
                />
              </label>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default memo(LayerEditor);
