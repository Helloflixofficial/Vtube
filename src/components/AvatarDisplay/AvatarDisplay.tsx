// ============================================================
// AvatarDisplay.tsx — Lightweight Multi-Layer Renderer
// Honors layer transforms, blend modes, blinking, breathing,
// talking bob, and eye tracking with minimal CPU/RAM overhead
// ============================================================

import { type FC, useRef, useState, useEffect, useMemo, memo, type CSSProperties } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { useMicSpeech } from '../../hooks/useMicSpeech';
import { useCameraBlink } from '../../hooks/useCameraBlink';
import { hasCustomEyePair } from '../../types/eyes';
import EyePairRenderer from './EyePairRenderer';
import type { CharacterLayer } from '../../types';

interface LayerRenderProps {
  layer: CharacterLayer;
  style: CSSProperties;
}

const AvatarLayerImage = memo(({ layer, style }: LayerRenderProps) => {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [layer.src]);

  if (broken) return null;

  return (
    <img
      src={layer.src}
      alt={layer.name}
      className="avatar-img"
      draggable={false}
      style={style}
      onError={() => {
        console.warn('[AvatarDisplay] Missing or corrupt layer image:', layer.name);
        setBroken(true);
      }}
    />
  );
});
AvatarLayerImage.displayName = 'AvatarLayerImage';

const AvatarDisplay: FC = () => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const speaking = useAppStore((s) => s.speaking);
  const cameraActive = useAppStore((s) => s.cameraActive);
  const faceDetected = useAppStore((s) => s.faceDetected);
  const eyesMovementsOn = Boolean(useAppStore((s) => s.settings.eyesMovementsEnabled));
  // Only subscribe to live gaze updates when Eyes Movements is explicitly ON (0 extra re-renders when OFF!)
  const liveGazeX = useAppStore((s) =>
    s.settings.eyesMovementsEnabled && s.cameraActive && s.faceDetected
      ? Math.round(((s.liveEyeMetrics.gazeLeftX + s.liveEyeMetrics.gazeRightX) * 0.5) * 9)
      : 0
  );
  const liveGazeY = useAppStore((s) =>
    s.settings.eyesMovementsEnabled && s.cameraActive && s.faceDetected
      ? Math.round(((s.liveEyeMetrics.gazeLeftY + s.liveEyeMetrics.gazeRightY) * 0.5) * 6)
      : 0
  );
  const isSleeping = useAppStore((s) => s.isSleeping);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const isDragging = useRef(false);
  const [draggingUi, setDraggingUi] = useState(false);
  const startPos = useRef({ x: 0, y: 0 });
  const startOffset = useRef({ x: 0, y: 0 });
  const dragOffsetRef = useRef({ x: settings.avatarOffsetX ?? 0, y: settings.avatarOffsetY ?? 0 });
  const [localOffset, setLocalOffset] = useState({ x: settings.avatarOffsetX ?? 0, y: settings.avatarOffsetY ?? 0 });

  const [isAutoBlinking, setIsAutoBlinking] = useState(false);
  const [isCamBlinking, setIsCamBlinking] = useState(false);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [hudText, setHudText] = useState<string | null>(null);
  const hudTimerRef = useRef<number | undefined>(undefined);
  const wheelPersistRef = useRef<number | undefined>(undefined);
  const scaleRef = useRef(settings.avatarScale ?? 1.0);
  const opacityRef = useRef(settings.avatarOpacity ?? 100);
  const [localScale, setLocalScale] = useState(settings.avatarScale ?? 1.0);
  const [localOpacity, setLocalOpacity] = useState(settings.avatarOpacity ?? 100);

  const showHud = (text: string) => {
    setHudText(text);
    if (hudTimerRef.current !== undefined) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudText(null), 900);
  };

  useEffect(() => {
    const nextScale = Number.isFinite(settings.avatarScale) ? Math.min(5.0, Math.max(0.2, settings.avatarScale)) : 1.0;
    scaleRef.current = nextScale;
    setLocalScale(nextScale);
  }, [settings.avatarScale]);

  useEffect(() => {
    const rawOpacity = settings.avatarOpacity ?? 100;
    const nextOpacity = Number.isFinite(rawOpacity) ? Math.min(100, Math.max(10, rawOpacity)) : 100;
    opacityRef.current = nextOpacity;
    setLocalOpacity(nextOpacity);
  }, [settings.avatarOpacity]);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== undefined) window.clearTimeout(hudTimerRef.current);
      if (wheelPersistRef.current !== undefined) window.clearTimeout(wheelPersistRef.current);
    };
  }, []);

  useEffect(() => {
    const next = { x: settings.avatarOffsetX ?? 0, y: settings.avatarOffsetY ?? 0 };
    dragOffsetRef.current = next;
    setLocalOffset(next);
  }, [settings.avatarOffsetX, settings.avatarOffsetY]);

  const layers = useMemo(() => {
    const characterLayers = settings.characterLayers || [];
    return characterLayers
      .filter((l) => l.enabled && Boolean(l.src))
      .sort((a, b) => a.zIndex - b.zIndex);
  }, [settings.characterLayers]);

  const customEyeRigActive = useMemo(
    () => hasCustomEyePair(settings.myEyes),
    [settings.myEyes]
  );

  const hasBlinkLayers = useMemo(
    () => customEyeRigActive || layers.some((l) => l.animateOnBlink || l.type === 'eyes_base'),
    [customEyeRigActive, layers]
  );
  const hasEyeTrackLayers = useMemo(() => layers.some((l) => l.trackEyes), [layers]);
  const hasBreatheLayers = useMemo(() => layers.some((l) => l.breatheIdle), [layers]);
  const hasBobLayers = useMemo(() => layers.some((l) => l.bobWhenTalking), [layers]);

  const hasSpeakingMouth = useMemo(
    () => layers.some((l) => l.type === 'mouth_open' || l.showWhenTalking),
    [layers]
  );

  const useCameraBlinkSync = cameraActive && faceDetected;
  const isBlinking = useCameraBlinkSync ? isCamBlinking : isAutoBlinking;

  useCameraBlink({
    enabled: !isSleeping && cameraActive && hasBlinkLayers,
    onBlinkChange: setIsCamBlinking,
    blinkThreshold: 0.28,
  });

  // Auto-blink fallback every 6s (paused when live camera face tracking is active)
  useEffect(() => {
    if (!hasBlinkLayers || useCameraBlinkSync) {
      setIsAutoBlinking(false);
      return;
    }
    let blinkTimeout: number | undefined;
    const blinkInterval = window.setInterval(() => {
      setIsAutoBlinking(true);
      blinkTimeout = window.setTimeout(() => setIsAutoBlinking(false), 150);
    }, 6000);
    return () => {
      window.clearInterval(blinkInterval);
      if (blinkTimeout !== undefined) window.clearTimeout(blinkTimeout);
    };
  }, [hasBlinkLayers, useCameraBlinkSync]);

  // Mouse eye tracking (only active when a layer enables trackEyes)
  useEffect(() => {
    if (!hasEyeTrackLayers) {
      setEyeOffset({ x: 0, y: 0 });
      return;
    }
    let rafId = 0;
    let latestX = 0;
    let latestY = 0;
    const onMove = (e: MouseEvent) => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      latestX = ((e.clientX / vw) * 2 - 1) * 8;
      latestY = ((e.clientY / vh) * 2 - 1) * 5;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          setEyeOffset({ x: latestX, y: latestY });
        });
      }
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [hasEyeTrackLayers]);

  // GPU CSS breathing/bob class replaces the old 25 FPS JS React re-render loop (0% idle CPU)
  const containerMotionClass = hasBobLayers && speaking
    ? 'speaking'
    : hasBreatheLayers && !speaking
    ? 'breathing'
    : '';

  const positionLocked = Boolean(settings.lockPosition);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || positionLocked) return;
    isDragging.current = true;
    setDraggingUi(true);
    startPos.current = { x: e.clientX, y: e.clientY };
    startOffset.current = { ...dragOffsetRef.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - startPos.current.x;
    const dy = e.clientY - startPos.current.y;
    const next = { x: startOffset.current.x + dx, y: startOffset.current.y + dy };
    dragOffsetRef.current = next;
    setLocalOffset(next);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    isDragging.current = false;
    setDraggingUi(false);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    updateSettings({
      avatarOffsetX: Math.round(dragOffsetRef.current.x),
      avatarOffsetY: Math.round(dragOffsetRef.current.y),
    });
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (positionLocked) {
      showHud('Locked 🔒');
      return;
    }
    dragOffsetRef.current = { x: 0, y: 0 };
    setLocalOffset({ x: 0, y: 0 });
    if (e.ctrlKey) {
      scaleRef.current = 1.0;
      setLocalScale(1.0);
      updateSettings({ avatarOffsetX: 0, avatarOffsetY: 0, avatarScale: 1.0 });
      showHud('Reset 1.00×');
    } else {
      updateSettings({ avatarOffsetX: 0, avatarOffsetY: 0 });
      showHud('Centered');
    }
  };

  const handleMouseDownAux = (e: React.MouseEvent) => {
    if (positionLocked) return;
    // Middle-click resets position & scale
    if (e.button === 1) {
      e.preventDefault();
      dragOffsetRef.current = { x: 0, y: 0 };
      scaleRef.current = 1.0;
      setLocalOffset({ x: 0, y: 0 });
      setLocalScale(1.0);
      updateSettings({ avatarOffsetX: 0, avatarOffsetY: 0, avatarScale: 1.0 });
      showHud('Reset 1.00×');
    }
  };

  // Mouse wheel gestures:
  // - Ctrl + Wheel (or plain Wheel): Zoom avatar (0.2x - 5.0x)
  // - Shift + Wheel: Adjust opacity (10% - 100%)
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (positionLocked) {
      showHud('Locked 🔒');
      return;
    }
    const dir = e.deltaY < 0 ? 1 : -1;

    if (e.shiftKey) {
      const nextOpacity = Math.round(Math.min(100, Math.max(10, opacityRef.current + dir * 5)));
      opacityRef.current = nextOpacity;
      setLocalOpacity(nextOpacity);
      showHud(`Opacity ${nextOpacity}%`);
      if (wheelPersistRef.current !== undefined) window.clearTimeout(wheelPersistRef.current);
      wheelPersistRef.current = window.setTimeout(() => {
        updateSettings({ avatarOpacity: opacityRef.current });
      }, 150);
      return;
    }

    const step = e.ctrlKey ? 0.08 : 0.1;
    const nextScale = Math.round(Math.min(5.0, Math.max(0.2, scaleRef.current * (1 + dir * step))) * 100) / 100;
    scaleRef.current = nextScale;
    setLocalScale(nextScale);
    showHud(`${nextScale.toFixed(2)}×`);
    if (wheelPersistRef.current !== undefined) window.clearTimeout(wheelPersistRef.current);
    wheelPersistRef.current = window.setTimeout(() => {
      updateSettings({ avatarScale: scaleRef.current });
    }, 150);
  };

  useMicSpeech({
    enabled: !isSleeping && settings.micEnabled,
    deviceId: settings.micDeviceId ?? '',
    sensitivity: settings.micSensitivity,
    noiseCompressorEnabled: settings.noiseCompressorEnabled ?? true,
    noiseRejectionStrength: settings.noiseRejectionStrength ?? 60,
    speakingHoldMs: settings.speakingHoldMs ?? 240,
  });

  const scale = useMemo(() => {
    return Number.isFinite(localScale) ? Math.min(5.0, Math.max(0.2, localScale)) : 1.0;
  }, [localScale]);

  const mirrorScaleX = settings.mirrorAvatar ? -1 : 1;
  const opacity = Math.min(1, Math.max(0.1, localOpacity / 100));
  const hasImages = layers.length > 0;

  return (
    <div
      ref={wrapperRef}
      className="avatar-wrapper"
      style={{ opacity }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDownAux}
    >
      {hudText && (
        <div
          style={{
            position: 'absolute',
            bottom: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 40,
            padding: '4px 10px',
            borderRadius: 999,
            background: 'rgba(18, 20, 32, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.28)',
            color: '#ffffff',
            fontSize: 11,
            fontWeight: 700,
            pointerEvents: 'none',
            backdropFilter: 'blur(10px)',
          }}
        >
          {hudText}
        </div>
      )}
      <div
        className="avatar-position-wrapper"
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `translate(${localOffset.x}px, ${localOffset.y}px) scale(${scale * mirrorScaleX}, ${scale})`,
          transition: draggingUi ? 'none' : 'transform 0.06s linear',
          cursor: positionLocked ? 'default' : draggingUi ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      >
        <div className={`avatar-image-container ${containerMotionClass}`}>
          {!hasImages && (
            <div style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: 'rgba(15, 18, 28, 0.55)',
              color: '#ffffff',
              fontSize: 12,
              textAlign: 'center',
              pointerEvents: 'none',
              border: '1px solid rgba(255, 255, 255, 0.16)',
            }}>
              Press <strong>S</strong> → <strong>Simple</strong> or <strong>Character</strong> to add images
            </div>
          )}

          {customEyeRigActive && <EyePairRenderer />}

          {layers.map((layer) => {
            let visible = true;

            const isClosedEyes =
              layer.type === 'eyes_base' &&
              Boolean(layer.hideWhenTalking || /close|cls/i.test(layer.name));
            const isOpenEyes = layer.type === 'eyes_base' && !isClosedEyes;

            // Hide legacy single eye layers only when custom separate My Eyes rig is active
            if (customEyeRigActive && (isOpenEyes || isClosedEyes)) {
              return null;
            }

            if (layer.animateOnBlink || layer.type === 'eyes_base') {
              if (isBlinking) {
                if (isOpenEyes) visible = false;
                if (isClosedEyes) visible = true;
              } else {
                if (isOpenEyes) visible = true;
                if (isClosedEyes) visible = false;
              }
            }

            const isSpeakingMouth = layer.type === 'mouth_open' || Boolean(layer.showWhenTalking);
            const isClosedMouth = layer.type === 'mouth_closed';

            if (isSpeakingMouth && !speaking) visible = false;
            if (isClosedMouth && hasSpeakingMouth && speaking) visible = false;
            if (layer.hideWhenTalking && speaking && !isClosedEyes) visible = false;

            if (!visible) return null;

            const applyGaze = eyesMovementsOn && (isOpenEyes || isClosedEyes);
            const tx =
              (layer.offsetX ?? 0) +
              (applyGaze && cameraActive && faceDetected
                ? liveGazeX
                : layer.trackEyes
                ? eyeOffset.x
                : 0);
            const ty =
              (layer.offsetY ?? 0) +
              (applyGaze && cameraActive && faceDetected
                ? liveGazeY
                : layer.trackEyes
                ? eyeOffset.y
                : 0);
            const sx = (layer.scale ?? 1) * (layer.flipX ? -1 : 1);
            const sy = (layer.scale ?? 1) * (layer.flipY ? -1 : 1);
            const rot = layer.rotation ?? 0;

            const layerStyle: CSSProperties = {
              zIndex: layer.zIndex,
              opacity: Math.min(1, Math.max(0, (layer.opacity ?? 100) / 100)),
              mixBlendMode: layer.blendMode ?? 'normal',
              transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) rotate(${rot}deg) scale(${sx}, ${sy})`,
              transformOrigin: 'center center',
            };

            return <AvatarLayerImage key={layer.id} layer={layer} style={layerStyle} />;
          })}
        </div>
      </div>
    </div>
  );
};

export default memo(AvatarDisplay);
