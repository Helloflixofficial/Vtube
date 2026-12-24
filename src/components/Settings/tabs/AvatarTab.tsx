// ============================================================
// components/Settings/tabs/AvatarTab.tsx
// Uniform-size, renameable, drag-to-reorder PNG layer list
// with real-time z-order & right-click context menu:
//   Move to Top / Move Up / Move Down / Move to Bottom / Rename
// ============================================================

import { type FC, useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import { DEFAULT_AVATAR_LAYERS, type AvatarLayer } from '../../../types';
import {
  validateAndReadImage,
  hasAspectMismatch,
  type ImageMetadata,
} from '../../../utils/imageValidator';

function resolveLayers(settings: {
  avatarLayers?: AvatarLayer[];
  speakingImage?: string;
  speakingImage2?: string;
  defaultImages?: string[];
}): AvatarLayer[] {
  if (Array.isArray(settings.avatarLayers) && settings.avatarLayers.length > 0) {
    return settings.avatarLayers;
  }
  const defaults = Array.isArray(settings.defaultImages) ? settings.defaultImages : [];
  return DEFAULT_AVATAR_LAYERS.map((layer) => {
    if (layer.id === 'talking-1' && settings.speakingImage) return { ...layer, src: settings.speakingImage };
    if (layer.id === 'talking-2' && settings.speakingImage2) return { ...layer, src: settings.speakingImage2 };
    if (layer.id.startsWith('default-')) {
      const idx = parseInt(layer.id.replace('default-', ''), 10) - 1;
      if (defaults[idx]) return { ...layer, src: defaults[idx] };
    }
    return { ...layer };
  });
}

interface ContextMenuState {
  layerId: string;
  x: number;
  y: number;
}

const AvatarTab: FC = () => {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const layers = resolveLayers(settings);
  const [imageMeta, setImageMeta] = useState<Partial<Record<string, ImageMetadata>>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<ContextMenuState | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Close context menu on any click or Escape
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const commitLayers = (next: AvatarLayer[]) => {
    updateSettings({ avatarLayers: next });
  };

  const handleUpload = async (layerId: string, file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const { dataUrl, meta } = await validateAndReadImage(file);
      const current = resolveLayers(useAppStore.getState().settings);
      commitLayers(current.map((l) => (l.id === layerId ? { ...l, src: dataUrl } : l)));
      setImageMeta((prev) => ({ ...prev, [layerId]: meta }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load image.');
    }
  };

  const handleRemoveImage = (layerId: string) => {
    commitLayers(layers.map((l) => (l.id === layerId ? { ...l, src: '' } : l)));
    setImageMeta((prev) => {
      const next = { ...prev };
      delete next[layerId];
      return next;
    });
  };

  const startRename = (layer: AvatarLayer) => {
    setEditingId(layer.id);
    setEditingName(layer.name);
    setCtxMenu(null);
  };

  const finishRename = (layerId: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      commitLayers(layers.map((l) => (l.id === layerId ? { ...l, name: trimmed } : l)));
    }
    setEditingId(null);
  };

  const moveLayer = (layerId: string, action: 'top' | 'up' | 'down' | 'bottom') => {
    const idx = layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return;
    const next = [...layers];
    const [item] = next.splice(idx, 1);
    if (action === 'top') next.unshift(item);
    else if (action === 'bottom') next.push(item);
    else if (action === 'up') next.splice(Math.max(0, idx - 1), 0, item);
    else if (action === 'down') next.splice(Math.min(next.length, idx + 1), 0, item);
    commitLayers(next);
    setCtxMenu(null);
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = layers.findIndex((l) => l.id === dragId);
    const toIdx = layers.findIndex((l) => l.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...layers];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    commitLayers(next);
    setDragId(null);
    setDragOverId(null);
  };

  const firstRatio = layers
    .map((l) => imageMeta[l.id]?.aspectRatio)
    .find((r): r is number => typeof r === 'number');

  const ctxLayer = ctxMenu ? layers.find((l) => l.id === ctxMenu.layerId) : null;
  const ctxIdx = ctxLayer ? layers.findIndex((l) => l.id === ctxLayer.id) : -1;

  return (
    <div className="settings-content">
      <div className="settings-section">
        <div className="settings-section-title">Avatar Layers (Top = Front on Screen)</div>
        <div className="info-box">
          <span className="info-box-icon">↕️</span>
          <span>
            Drag cards to reorder layers in real time. Double-click a name to rename, or{' '}
            <strong>right-click</strong> any card for <strong>Move to Top / Bottom</strong>.
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {layers.map((layer, idx) => {
            const hasImg = !!layer.src;
            const meta = imageMeta[layer.id];
            const mismatch =
              meta !== undefined &&
              firstRatio !== undefined &&
              hasAspectMismatch(firstRatio, meta.aspectRatio);
            const isDragging = dragId === layer.id;
            const isDragOver = dragOverId === layer.id && dragId !== layer.id;

            return (
              <div
                key={layer.id}
                id={`avatar-layer-${layer.id}`}
                draggable={editingId !== layer.id}
                onDragStart={() => setDragId(layer.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverId !== layer.id) setDragOverId(layer.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(layer.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setCtxMenu({ layerId: layer.id, x: e.clientX, y: e.clientY });
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  height: 62,
                  padding: '8px 10px',
                  borderRadius: 12,
                  background: isDragOver ? 'var(--tab-active-bg)' : 'var(--card-bg)',
                  border: isDragOver
                    ? '2px solid var(--accent)'
                    : hasImg
                      ? '1.5px solid rgba(139, 92, 246, 0.5)'
                      : '1px solid var(--glass-border)',
                  boxShadow: 'var(--card-shadow)',
                  opacity: isDragging ? 0.45 : 1,
                  cursor: editingId === layer.id ? 'text' : 'grab',
                  transition: 'border-color 0.12s ease, background 0.12s ease',
                  boxSizing: 'border-box',
                }}
              >
                {/* Left: drag handle + uniform thumbnail + editable name */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                  <span
                    title="Drag to reorder"
                    style={{
                      fontSize: 13,
                      lineHeight: 1,
                      color: 'var(--text-subtle)',
                      userSelect: 'none',
                      flexShrink: 0,
                    }}
                  >
                    ⋮⋮
                  </span>

                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 8,
                      overflow: 'hidden',
                      background: 'var(--tab-track-bg)',
                      border: '1px solid var(--glass-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {hasImg ? (
                      <img
                        src={layer.src}
                        alt={layer.name}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        draggable={false}
                      />
                    ) : (
                      <span style={{ fontSize: 16, opacity: 0.55 }}>
                        {layer.role === 'talking' ? '🗣️' : '🖼️'}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, flex: 1 }}>
                    {editingId === layer.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onBlur={() => finishRename(layer.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') finishRename(layer.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        style={{
                          width: '100%',
                          fontSize: 12,
                          fontWeight: 600,
                          padding: '2px 5px',
                          borderRadius: 5,
                          border: '1px solid var(--accent)',
                          background: 'var(--input-bg)',
                          color: 'var(--text)',
                          outline: 'none',
                        }}
                      />
                    ) : (
                      <span
                        title="Double-click to rename"
                        onDoubleClick={() => startRename(layer)}
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: 'var(--text)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {layer.name}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 9.5,
                        color: mismatch ? 'var(--warning)' : 'var(--text-muted)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      #{idx + 1} · {layer.role === 'talking' ? 'Talking' : 'Always'}
                      {meta ? ` · ${meta.width}×${meta.height}` : hasImg ? ' · Ready' : ' · Empty'}
                      {mismatch ? ' ⚠' : ''}
                    </span>
                  </div>
                </div>

                {/* Right: uniform action buttons */}
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  <input
                    ref={(el) => { fileInputRefs.current[layer.id] = el; }}
                    type="file"
                    accept="image/png, image/jpeg, image/webp"
                    style={{ display: 'none' }}
                    onChange={(e) => handleUpload(layer.id, e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="btn-card-action"
                    style={{ flex: 'none', padding: '5px 8px', fontSize: 10 }}
                    onClick={() => fileInputRefs.current[layer.id]?.click()}
                  >
                    {hasImg ? 'Change' : 'Upload'}
                  </button>
                  {hasImg && (
                    <button
                      type="button"
                      className="btn-card-action danger"
                      style={{ flex: 'none', padding: '5px 7px', fontSize: 10 }}
                      onClick={() => handleRemoveImage(layer.id)}
                      title="Remove image"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {uploadError && (
        <div
          className="info-box"
          style={{
            background: 'rgba(239,68,68,0.1)',
            borderColor: 'rgba(239,68,68,0.35)',
            color: 'var(--danger)',
          }}
        >
          <span className="info-box-icon">⚠️</span>
          <span>{uploadError}</span>
        </div>
      )}

      {/* Right-click context menu */}
      {ctxMenu && ctxLayer && (
        <div
          id="avatar-layer-context-menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: Math.min(ctxMenu.y, window.innerHeight - 210),
            left: Math.min(ctxMenu.x, window.innerWidth - 170),
            width: 162,
            background: 'var(--panel-bg)',
            border: '1px solid var(--glass-border)',
            borderRadius: 10,
            boxShadow: 'var(--panel-shadow)',
            padding: 5,
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <button
            type="button"
            className="btn-card-action"
            style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none', background: 'transparent' }}
            disabled={ctxIdx <= 0}
            onClick={() => moveLayer(ctxLayer.id, 'top')}
          >
            ⤒ Move to Top
          </button>
          <button
            type="button"
            className="btn-card-action"
            style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none', background: 'transparent' }}
            disabled={ctxIdx <= 0}
            onClick={() => moveLayer(ctxLayer.id, 'up')}
          >
            ↑ Move Up
          </button>
          <button
            type="button"
            className="btn-card-action"
            style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none', background: 'transparent' }}
            disabled={ctxIdx >= layers.length - 1}
            onClick={() => moveLayer(ctxLayer.id, 'down')}
          >
            ↓ Move Down
          </button>
          <button
            type="button"
            className="btn-card-action"
            style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none', background: 'transparent' }}
            disabled={ctxIdx >= layers.length - 1}
            onClick={() => moveLayer(ctxLayer.id, 'bottom')}
          >
            ⤓ Move to Bottom
          </button>
          <div style={{ height: 1, background: 'var(--glass-border)', margin: '3px 0' }} />
          <button
            type="button"
            className="btn-card-action"
            style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none', background: 'transparent' }}
            onClick={() => startRename(ctxLayer)}
          >
            ✏️ Rename
          </button>
          <button
            type="button"
            className="btn-card-action"
            style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none', background: 'transparent' }}
            onClick={() => {
              fileInputRefs.current[ctxLayer.id]?.click();
              setCtxMenu(null);
            }}
          >
            📁 {ctxLayer.src ? 'Change Image' : 'Upload Image'}
          </button>
          {ctxLayer.src && (
            <button
              type="button"
              className="btn-card-action danger"
              style={{ justifyContent: 'flex-start', padding: '6px 9px', border: 'none' }}
              onClick={() => {
                handleRemoveImage(ctxLayer.id);
                setCtxMenu(null);
              }}
            >
              🗑️ Remove Image
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AvatarTab;
