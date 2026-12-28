// ============================================================
// components/AvatarDisplay/EyePairRenderer.tsx
// Lightweight Left + Right Eye Rig renderer:
//   - Clips iris, highlight & custom overlay inside eye white (sclera)
//   - Smooth gaze interpolation (no jitter), max 30 FPS (setInterval)
//   - Keeps animating cleanly when window is covered/backgrounded
//   - Supports winks, half-closed frame, wide/squint, shimmer & pulse
// ============================================================

import { type FC, memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { DEFAULT_MY_EYES, type EyeParts, type MyEyesSettings } from '../../types/eyes';

interface Props {
  settings?: MyEyesSettings;
  previewMode?: boolean;
}

interface SmoothState {
  lx: number;
  ly: number;
  rx: number;
  ry: number;
  blinkL: number;
  blinkR: number;
  wideL: number;
  wideR: number;
  squintL: number;
  squintR: number;
  phase: number;
}

const FRAME_MS = 66; // ~15 FPS cap for low-end integrated laptops

const SafeEyeImg: FC<{ src: string; alt: string; style?: CSSProperties }> = memo(({ src, alt, style }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  if (!src || broken) return null;
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      onError={() => setBroken(true)}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        pointerEvents: 'none',
        ...style,
      }}
    />
  );
});
SafeEyeImg.displayName = 'SafeEyeImg';

const renderEyeSide = (
  label: string,
  parts: EyeParts,
  blinkVal: number,
  gazeX: number,
  gazeY: number,
  wideVal: number,
  squintVal: number,
  cfg: MyEyesSettings,
  phase: number
) => {
  const hasGaze = cfg.gazeEnabled && Boolean(parts.sclera && parts.iris);
  const closeTh = cfg.closeThreshold;
  const halfTh = Math.max(0.08, closeTh * 0.55);

  const isClosed = blinkVal >= closeTh;
  const isHalfClosed = !isClosed && cfg.useHalfClosed && Boolean(parts.halfClosed) && blinkVal >= halfTh;

  // Clip container masks iris/highlight/overlay inside sclera silhouette
  const clipStyle: CSSProperties = parts.sclera
    ? {
        position: 'absolute',
        inset: 0,
        WebkitMaskImage: `url(${parts.sclera})`,
        maskImage: `url(${parts.sclera})`,
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
      }
    : { position: 'absolute', inset: 0 };

  const irisScale =
    (cfg.pulseEnabled ? 1 + Math.sin(phase * cfg.pulseSpeed * 2.2) * cfg.pulseStrength : 1) *
    (cfg.wideEnabled ? 1 + wideVal * cfg.wideSensitivity * 0.12 : 1);
  const eyeScaleY =
    (cfg.wideEnabled ? 1 + wideVal * cfg.wideSensitivity * 0.16 : 1) *
    (cfg.squintEnabled ? 1 - squintVal * cfg.squintSensitivity * 0.22 : 1);

  const shimmerOpacity = cfg.shimmerEnabled
    ? 0.7 + 0.3 * Math.sin(phase * cfg.shimmerSpeed * 3.2)
    : 1;

  const tx = hasGaze ? gazeX : 0;
  const ty = hasGaze ? gazeY : 0;

  return (
    <div
      key={label}
      style={{
        position: 'absolute',
        inset: 0,
        transform: `scaleY(${eyeScaleY.toFixed(3)})`,
        transformOrigin: 'center center',
        pointerEvents: 'none',
      }}
    >
      {/* Closed frame */}
      {isClosed && parts.closed && <SafeEyeImg src={parts.closed} alt={`${label} Closed`} />}

      {/* Half-closed transition frame */}
      {isHalfClosed && <SafeEyeImg src={parts.halfClosed} alt={`${label} Half`} />}

      {/* Open eye stack */}
      {!isClosed && !isHalfClosed && (
        <>
          <SafeEyeImg src={parts.sclera} alt={`${label} White`} />
          <div style={clipStyle}>
            <SafeEyeImg
              src={parts.iris}
              alt={`${label} Iris`}
              style={{
                transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${irisScale.toFixed(3)})`,
              }}
            />
            <SafeEyeImg
              src={parts.highlight}
              alt={`${label} Highlight`}
              style={{
                opacity: shimmerOpacity,
                transform: `translate(${(tx * 0.55).toFixed(2)}px, ${(ty * 0.55).toFixed(2)}px)`,
              }}
            />
            {cfg.overlayEnabled && cfg.overlaySrc && (
              <SafeEyeImg src={cfg.overlaySrc} alt={`${label} Overlay`} />
            )}
          </div>
          <SafeEyeImg src={parts.upperLid} alt={`${label} Lid`} />
        </>
      )}

      {/* Eyebrow lifts slightly on wide eyes */}
      <SafeEyeImg
        src={parts.eyebrow}
        alt={`${label} Brow`}
        style={{
          transform: cfg.wideEnabled && wideVal > 0.05
            ? `translateY(${(-wideVal * cfg.wideSensitivity * 6).toFixed(2)}px)`
            : undefined,
        }}
      />
    </div>
  );
};

const EyePairRenderer: FC<Props> = ({ settings, previewMode = false }) => {
  const storeEyes = useAppStore((s) => s.settings.myEyes);
  const cfg = settings ?? storeEyes ?? DEFAULT_MY_EYES;

  const smoothRef = useRef<SmoothState>({
    lx: 0, ly: 0, rx: 0, ry: 0,
    blinkL: 0, blinkR: 0,
    wideL: 0, wideR: 0, squintL: 0, squintR: 0,
    phase: 0,
  });
  const [frame, setFrame] = useState<SmoothState>(smoothRef.current);

  // Auto-blink state (used when camera face is lost or off)
  const autoStateRef = useRef({ blinking: false, nextBlinkAt: 0, endAt: 0, pendingDouble: false });

  useEffect(() => {
    const start = performance.now();
    autoStateRef.current.nextBlinkAt = start + cfg.autoMinSec * 1000;

    const id = window.setInterval(() => {
      const now = performance.now();
      const live = useAppStore.getState().liveEyeMetrics;
      const s = smoothRef.current;
      const alpha = Math.min(0.95, Math.max(0.08, 1 - cfg.smoothing));

      let targetBlinkL = 0;
      let targetBlinkR = 0;
      let targetGX = 0;
      let targetGY = 0;
      let targetGRX = 0;
      let targetGRY = 0;
      let targetWideL = 0;
      let targetWideR = 0;
      let targetSquintL = 0;
      let targetSquintR = 0;

      if (live.faceDetected) {
        if (cfg.linkBlinks) {
          const avg = (live.blinkLeft + live.blinkRight) * 0.5;
          targetBlinkL = avg;
          targetBlinkR = avg;
        } else {
          targetBlinkL = live.blinkLeft;
          targetBlinkR = live.blinkRight;
        }
        const mx = cfg.mirrorX ? -1 : 1;
        const my = cfg.invertY ? -1 : 1;
        targetGX = (live.gazeLeftX - cfg.centerX) * mx * cfg.sensitivity * cfg.rangeX;
        targetGY = (live.gazeLeftY - cfg.centerY) * my * cfg.sensitivity * cfg.rangeY;
        targetGRX = (live.gazeRightX - cfg.centerX) * mx * cfg.sensitivity * cfg.rangeX;
        targetGRY = (live.gazeRightY - cfg.centerY) * my * cfg.sensitivity * cfg.rangeY;
        targetWideL = live.wideLeft;
        targetWideR = live.wideRight;
        targetSquintL = live.squintLeft;
        targetSquintR = live.squintRight;
      } else {
        // Lightweight auto-blink timer with optional double-blink
        const a = autoStateRef.current;
        if (a.blinking) {
          if (now >= a.endAt) {
            a.blinking = false;
            if (a.pendingDouble) {
              a.pendingDouble = false;
              a.nextBlinkAt = now + 110;
            } else {
              const span = Math.max(0.5, cfg.autoMaxSec - cfg.autoMinSec);
              a.nextBlinkAt = now + (cfg.autoMinSec + Math.random() * span) * 1000;
            }
          }
        } else if (now >= a.nextBlinkAt) {
          a.blinking = true;
          a.endAt = now + cfg.autoDurationMs;
          a.pendingDouble = Math.random() < cfg.doubleBlinkChance;
        }
        targetBlinkL = a.blinking ? 1 : 0;
        targetBlinkR = a.blinking ? 1 : 0;
      }

      const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

      s.lx = lerp(s.lx, clamp(targetGX, cfg.rangeX), alpha);
      s.ly = lerp(s.ly, clamp(targetGY, cfg.rangeY), alpha);
      s.rx = lerp(s.rx, clamp(targetGRX, cfg.rangeX), alpha);
      s.ry = lerp(s.ry, clamp(targetGRY, cfg.rangeY), alpha);
      s.blinkL = targetBlinkL;
      s.blinkR = targetBlinkR;
      s.wideL = lerp(s.wideL, targetWideL, alpha);
      s.wideR = lerp(s.wideR, targetWideR, alpha);
      s.squintL = lerp(s.squintL, targetSquintL, alpha);
      s.squintR = lerp(s.squintR, targetSquintR, alpha);

      if (cfg.shimmerEnabled || cfg.pulseEnabled) {
        s.phase = (now - start) / 1000;
      }

      // Redraw only when values change visibly
      setFrame((prev) => {
        if (
          Math.abs(prev.lx - s.lx) < 0.08 &&
          Math.abs(prev.ly - s.ly) < 0.08 &&
          Math.abs(prev.rx - s.rx) < 0.08 &&
          Math.abs(prev.ry - s.ry) < 0.08 &&
          prev.blinkL === s.blinkL &&
          prev.blinkR === s.blinkR &&
          Math.abs(prev.wideL - s.wideL) < 0.02 &&
          Math.abs(prev.squintL - s.squintL) < 0.02 &&
          prev.phase === s.phase
        ) {
          return prev;
        }
        return { ...s };
      });
    }, FRAME_MS);

    return () => window.clearInterval(id);
  }, [cfg]);

  if (!cfg.enabled && !previewMode) return null;

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 42 }}>
      {renderEyeSide('Left Eye', cfg.left, frame.blinkL, frame.lx, frame.ly, frame.wideL, frame.squintL, cfg, frame.phase)}
      {renderEyeSide('Right Eye', cfg.right, frame.blinkR, frame.rx, frame.ry, frame.wideR, frame.squintR, cfg, frame.phase)}
    </div>
  );
};

export default memo(EyePairRenderer);
