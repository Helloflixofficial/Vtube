// ============================================================
// types/eyes.ts — Separate Left & Right "My Eyes" configuration
// Kept optional & backward compatible with single Eyes (Open)
// ============================================================

export type EyePartKey =
  | 'sclera'      // Eye white (used as clip mask for iris/highlight/overlay)
  | 'iris'        // Iris / pupil (moves with gaze)
  | 'highlight'   // Catchlight / highlight (moves subtly with gaze)
  | 'upperLid'    // Upper lid / lashes
  | 'closed'      // Closed eye frame
  | 'halfClosed'  // Optional half-closed frame
  | 'eyebrow';    // Eyebrow

export interface EyeParts {
  sclera: string;
  iris: string;
  highlight: string;
  upperLid: string;
  closed: string;
  halfClosed: string;
  eyebrow: string;
}

export interface LiveEyeMetrics {
  faceDetected: boolean;
  blinkLeft: number;
  blinkRight: number;
  gazeLeftX: number;  // -1 (left) to +1 (right)
  gazeLeftY: number;  // -1 (up) to +1 (down)
  gazeRightX: number;
  gazeRightY: number;
  wideLeft: number;
  wideRight: number;
  squintLeft: number;
  squintRight: number;
}

export interface MyEyesSettings {
  enabled: boolean;          // false by default so existing single Eyes (Open) stays unchanged
  linkEyes: boolean;         // true = upload/remove edits both left & right together
  left: EyeParts;
  right: EyeParts;

  // Blinking
  closeThreshold: number;    // 0.15 - 0.70
  openThreshold: number;     // 0.08 - 0.55
  linkBlinks: boolean;       // true = blink both together, false = allow winks
  useHalfClosed: boolean;    // show optional halfClosed image during transition

  // Auto-blink (when camera off or face lost)
  autoMinSec: number;        // 1 - 15
  autoMaxSec: number;        // 2 - 20
  autoDurationMs: number;    // 80 - 400
  doubleBlinkChance: number; // 0 - 1 (0.2 = 20%)

  // Gaze tracking (active only when sclera + iris images exist)
  gazeEnabled: boolean;
  rangeX: number;            // px max horizontal movement
  rangeY: number;            // px max vertical movement
  sensitivity: number;       // 0.3 - 2.5
  smoothing: number;         // 0.1 - 0.9 (higher = smoother)
  mirrorX: boolean;
  invertY: boolean;
  centerX: number;           // calibration offset (-1..1)
  centerY: number;           // calibration offset (-1..1)

  // Expressions from face
  wideEnabled: boolean;
  wideSensitivity: number;   // 0.2 - 1.0
  squintEnabled: boolean;
  squintSensitivity: number; // 0.2 - 1.0

  // Lightweight eye effects (all OFF by default)
  shimmerEnabled: boolean;
  shimmerSpeed: number;      // 0.5 - 3.0
  pulseEnabled: boolean;
  pulseSpeed: number;        // 0.5 - 3.0
  pulseStrength: number;     // 0.02 - 0.20
  overlaySrc: string;        // optional custom PNG overlay clipped inside eye white
  overlayEnabled: boolean;
}

export const EMPTY_EYE_PARTS: EyeParts = {
  sclera: '',
  iris: '',
  highlight: '',
  upperLid: '',
  closed: '',
  halfClosed: '',
  eyebrow: '',
};

export const DEFAULT_MY_EYES: MyEyesSettings = {
  enabled: false,
  linkEyes: true,
  left: { ...EMPTY_EYE_PARTS },
  right: { ...EMPTY_EYE_PARTS },

  closeThreshold: 0.32,
  openThreshold: 0.18,
  linkBlinks: true,
  useHalfClosed: true,

  autoMinSec: 3,
  autoMaxSec: 7,
  autoDurationMs: 150,
  doubleBlinkChance: 0.2,

  gazeEnabled: true,
  rangeX: 10,
  rangeY: 6,
  sensitivity: 1.0,
  smoothing: 0.35,
  mirrorX: false,
  invertY: false,
  centerX: 0,
  centerY: 0,

  wideEnabled: false,
  wideSensitivity: 0.5,
  squintEnabled: false,
  squintSensitivity: 0.5,

  shimmerEnabled: false,
  shimmerSpeed: 1.2,
  pulseEnabled: false,
  pulseSpeed: 1.0,
  pulseStrength: 0.06,
  overlaySrc: '',
  overlayEnabled: false,
};

export const ZERO_EYE_METRICS: LiveEyeMetrics = {
  faceDetected: false,
  blinkLeft: 0,
  blinkRight: 0,
  gazeLeftX: 0,
  gazeLeftY: 0,
  gazeRightX: 0,
  gazeRightY: 0,
  wideLeft: 0,
  wideRight: 0,
  squintLeft: 0,
  squintRight: 0,
};

export function hasCustomEyePair(myEyes?: MyEyesSettings): boolean {
  if (!myEyes || !myEyes.enabled) return false;
  const sideHasAny = (p: EyeParts) =>
    Boolean(p.sclera || p.iris || p.highlight || p.upperLid || p.closed || p.halfClosed || p.eyebrow);
  return sideHasAny(myEyes.left) || sideHasAny(myEyes.right);
}
