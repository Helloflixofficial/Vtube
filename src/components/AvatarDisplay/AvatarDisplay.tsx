// ============================================================
// components/AvatarDisplay/AvatarDisplay.tsx
// Fast, lightweight PNG layer renderer (no camera/MediaPipe overhead)
// Keeps: live ordered layers, mic speaking swap, mirror, opacity,
// drag-to-move, keep-inside-screen, scroll-zoom, double-click center.
// ============================================================

import { type FC, useRef, useEffect, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useMicSpeech } from '../../hooks/useMicSpeech';
import { DEFAULT_AVATAR_LAYERS, type AvatarLayer } from '../../types';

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

const AvatarDisplay: FC = () => {
  const wrapperRef     = useRef<HTMLDivElement>(null);
  const speaking       = useAppStore((s) => s.speaking);
  const settings       = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  // Dragging logic (ref-backed so fast drags never drop position)
  const isDragging    = useRef(false);
  const startPos      = useRef({ x: 0, y: 0 });
  const startOffset   = useRef({ x: 0, y: 0 });
  const dragOffsetRef = useRef({
    x: settings.avatarOffsetX ?? 0,
    y: settings.avatarOffsetY ?? 0,
  });
  const [localOffset, setLocalOffset] = useState({
    x: settings.avatarOffsetX ?? 0,
    y: settings.avatarOffsetY ?? 0,
  });

  const clampOffset = (x: number, y: number) => {
    if (!(settings.keepInsideScreen ?? true) || !wrapperRef.current) {
      return { x, y };
    }
    const rect = wrapperRef.current.getBoundingClientRect();
    const maxX = Math.max(80, Math.round(rect.width * 0.9));
    const maxY = Math.max(80, Math.round(rect.height * 0.9));
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  useEffect(() => {
    const next = { x: settings.avatarOffsetX ?? 0, y: settings.avatarOffsetY ?? 0 };
    dragOffsetRef.current = next;
    setLocalOffset(next);
  }, [settings.avatarOffsetX, settings.avatarOffsetY]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    isDragging.current = true;
    startPos.current = { x: e.clientX, y: e.clientY };
    startOffset.current = { ...dragOffsetRef.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - startPos.current.x;
    const dy = e.clientY - startPos.current.y;
    const next = clampOffset(startOffset.current.x + dx, startOffset.current.y + dy);
    dragOffsetRef.current = next;
    setLocalOffset(next);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    isDragging.current = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    const clamped = clampOffset(dragOffsetRef.current.x, dragOffsetRef.current.y);
    dragOffsetRef.current = clamped;
    setLocalOffset(clamped);
    updateSettings({
      avatarOffsetX: Math.round(clamped.x),
      avatarOffsetY: Math.round(clamped.y),
    });
  };

  const handleDoubleClick = () => {
    const center = { x: 0, y: 0 };
    dragOffsetRef.current = center;
    setLocalOffset(center);
    updateSettings({ avatarOffsetX: 0, avatarOffsetY: 0 });
  };

  // Start lightweight microphone detection
  useMicSpeech({
    enabled: settings.micEnabled,
    sensitivity: settings.micSensitivity,
    noiseCompressorEnabled: settings.noiseCompressorEnabled ?? true,
    noiseRejectionStrength: settings.noiseRejectionStrength ?? 60,
    speakingHoldMs: settings.speakingHoldMs ?? 400,
  });

  const rawScale     = settings.avatarScale ?? 1.0;
  const scale        = Number.isFinite(rawScale) ? Math.min(5.0, Math.max(0.2, rawScale)) : 1.0;
  const safeOffsetX  = Number.isFinite(localOffset.x) ? localOffset.x : 0;
  const safeOffsetY  = Number.isFinite(localOffset.y) ? localOffset.y : 0;
  const mirrorScaleX = settings.mirrorAvatar ? -1 : 1;
  const opacity      = Math.min(1, Math.max(0.1, (settings.avatarOpacity ?? 100) / 100));

  const [brokenLayerIds, setBrokenLayerIds] = useState<Record<string, boolean>>({});
  useEffect(() => {
    setBrokenLayerIds({});
  }, [settings.avatarLayers, settings.speakingImage, settings.speakingImage2, settings.defaultImages]);

  const orderedLayers = resolveLayers(settings);
  const visibleLayers = orderedLayers.filter((l) => !!l.src && !brokenLayerIds[l.id]);
  const hasAnyImage   = visibleLayers.length > 0;

  const handleWheel = (e: React.WheelEvent) => {
    if (e.deltaY === 0) return;
    const step = 0.05;
    const newScale = Math.min(5.0, Math.max(0.2, scale + (e.deltaY < 0 ? step : -step)));
    updateSettings({ avatarScale: parseFloat(newScale.toFixed(2)) });
  };

  return (
    <div
      ref={wrapperRef}
      className="avatar-wrapper"
      onWheel={handleWheel}
      style={{ opacity }}
    >
      <div
        className="avatar-position-wrapper"
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `translate(${safeOffsetX}px, ${safeOffsetY}px) scale(${scale * mirrorScaleX}, ${scale})`,
          transition: isDragging.current ? 'none' : 'transform 0.06s linear',
          cursor: isDragging.current ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      >
        <div className="avatar-image-container">
          {!hasAnyImage && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                background: 'rgba(15, 18, 28, 0.55)',
                color: '#ffffff',
                fontSize: 12,
                textAlign: 'center',
                pointerEvents: 'none',
                border: '1px solid rgba(255, 255, 255, 0.16)',
              }}
            >
              No image set — press <strong>S</strong> → <strong>Avatar</strong> to upload
            </div>
          )}

          {/* Real-time ordered PNG layers: top of list = frontmost z-index */}
          {orderedLayers.map((layer, index) => {
            if (!layer.src || brokenLayerIds[layer.id]) return null;
            const isShown = layer.role === 'default' || speaking;
            const zIndex = orderedLayers.length - index;
            return (
              <img
                key={layer.id}
                id={`avatar-img-layer-${layer.id}`}
                src={layer.src}
                alt={layer.name}
                className="avatar-img"
                onError={() => {
                  console.warn(`[VTuber] Layer "${layer.name}" failed to load.`);
                  setBrokenLayerIds((prev) => ({ ...prev, [layer.id]: true }));
                }}
                style={{
                  opacity: isShown ? 1 : 0,
                  zIndex,
                  transition: 'none',
                }}
                draggable={false}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AvatarDisplay;
