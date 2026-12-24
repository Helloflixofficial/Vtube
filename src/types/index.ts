// ============================================================
// types/index.ts
// ============================================================

export type Expression = 'normal' | 'happy' | 'happyTears' | 'disturbed';

/** 
 * Face metrics derived from MediaPipe FaceLandmarker blend shapes.
 * All values are 0–1.
 */
export interface FaceMetrics {
  /** jaw open (0=closed, 1=wide open) */
  mouthOpen:   number;
  /** average smile score from both corners */
  smile:       number;
  /** blink score LEFT eye (0=open, 1=closed) */
  blinkLeft:   number;
  /** blink score RIGHT eye (0=open, 1=closed) */
  blinkRight:  number;
  /** brow raised / surprised */
  surprise:    number;
  /** cheek squint — eyes squinting from happiness */
  squint:      number;
  /** whether a face is currently detected */
  faceDetected: boolean;
}

export interface Sensitivity {
  mouthOpen:  number;   // jaw open threshold for "disturbed"
  smile:      number;   // smile threshold for "happy"
  surprise:   number;   // surprise threshold for "disturbed"
  blinkThreshold: number; // eye openness threshold for "happy tears"
}

export interface AvatarLayer {
  id: string;
  name: string;
  role: 'default' | 'talking'; // 'default' = always shown, 'talking' = shown while speaking
  src: string;
}

export const DEFAULT_AVATAR_LAYERS: AvatarLayer[] = [
  { id: 'talking-2', name: 'Talking Image 2', role: 'talking', src: '' },
  { id: 'talking-1', name: 'Talking Image 1', role: 'default', src: '' },
  { id: 'default-1', name: 'Default 1', role: 'default', src: '' },
  { id: 'default-2', name: 'Default 2', role: 'default', src: '' },
  { id: 'default-3', name: 'Default 3', role: 'default', src: '' },
  { id: 'default-4', name: 'Default 4', role: 'default', src: '' },
  { id: 'default-5', name: 'Default 5', role: 'default', src: '' },
];

export interface AppSettings {
  cameraDeviceId:    string;
  showCameraPreview: boolean;
  alwaysOnTop:       boolean;
  avatarScale:       number;
  backgroundColor:   string;
  sensitivity:       Sensitivity;
  autoStartCamera:   boolean;
  headlessMode:      boolean;
  micEnabled:             boolean;
  micSensitivity:         number; // 0-100 threshold
  noiseCompressorEnabled: boolean; // voice-only bandpass + compressor + spike rejection
  noiseRejectionStrength: number; // 0-100 strictness for ignoring cars/bikes/claps
  speakingBounceEnabled:  boolean; // false = swap to speaking image without bouncing
  speakingHoldMs:         number; // anti-flicker hold duration after speech stops
  uiTheme?:               'light' | 'dark'; // default: 'light' (soft white/lavender)
  // BongoCat-inspired model & overlay features
  mirrorAvatar?:          boolean; // flip avatar horizontally
  avatarOpacity?:         number;  // 10-100 (%)
  windowCornerRadius?:    number;  // 0-50 (%)
  hideOnHover?:           boolean; // fade avatar out when pointer hovers it
  hideOnHoverDelaySec?:   number;  // 0-10s delay before hover hide
  hideOnIdle?:            boolean; // fade avatar out after inactivity
  hideOnIdleDelaySec?:    number;  // 5-600s delay before idle hide
  rememberLastExpression?: boolean;
  lastExpression?:        Expression;
  toggleRepeatedExpression?: boolean;
  // Pointer tracking, breathing, key pop & onion-skin (BongoCat-inspired)
  pointerTrackingEnabled?: boolean;
  mirrorPointerX?:        boolean;
  mirrorPointerY?:        boolean;
  pointerStrength?:       number;  // 10-100 (%)
  idleBreathingEnabled?:  boolean;
  keyReactEnabled?:       boolean;
  keepInsideScreen?:      boolean;
  onionSkinEnabled?:      boolean;
  avatarOffsetX:          number;
  avatarOffsetY:     number;
  customImages:           Record<Expression, string>;
  speakingImage?:         string; // optional dedicated talking image (Frame 1)
  speakingImage2?:        string; // optional second talking frame (alternates while speaking)
  defaultImages?:         string[]; // 5 quick-select default image slots on the left side
  avatarLayers?:          AvatarLayer[]; // ordered PNG layer list (top item = frontmost)
  cameraMouthTrigger:     boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  cameraDeviceId:    '',
  showCameraPreview: true,
  alwaysOnTop:       false,
  avatarScale:       1.0,
  backgroundColor:   'transparent',
  sensitivity: {
    mouthOpen:  0.20,   // 20% jaw open = disturbed (shock)
    smile:      0.15,   // 15% smile corners = happy
    surprise:   0.20,   // 20% brow raise = disturbed (surprised)
    blinkThreshold: 0.30, // eye squint threshold for happy tears
  },
  autoStartCamera: true,
  headlessMode:    false,
  micEnabled:             true,
  micSensitivity:         25, // 25% volume triggers speaking (less sensitive to background noise)
  noiseCompressorEnabled: true,
  noiseRejectionStrength: 60,
  speakingBounceEnabled:  true,
  speakingHoldMs:         400,
  uiTheme:                'light',
  mirrorAvatar:           false,
  avatarOpacity:          100,
  windowCornerRadius:     4,
  hideOnHover:            false,
  hideOnHoverDelaySec:    0,
  hideOnIdle:             false,
  hideOnIdleDelaySec:     10,
  rememberLastExpression: false,
  lastExpression:         'normal',
  toggleRepeatedExpression: true,
  pointerTrackingEnabled: true,
  mirrorPointerX:         false,
  mirrorPointerY:         false,
  pointerStrength:        55,
  idleBreathingEnabled:   true,
  keyReactEnabled:        true,
  keepInsideScreen:       true,
  onionSkinEnabled:       false,
  avatarOffsetX:          0,
  avatarOffsetY:   0,
  customImages: {
    normal: '',
    happy: '',
    happyTears: '',
    disturbed: '',
  },
  speakingImage: '',
  speakingImage2: '',
  defaultImages: ['', '', '', '', ''],
  avatarLayers: DEFAULT_AVATAR_LAYERS,
  cameraMouthTrigger: false,
};

export const EXPRESSION_META: Record<Expression, { label: string; emoji: string; imagePath: string }> = {
  normal:     { label: 'Normal',      emoji: '😐', imagePath: '/expressions/normal-face.png' },
  happy:      { label: 'Happy',       emoji: '😊', imagePath: '/expressions/happy.png'        },
  happyTears: { label: 'Happy Tears', emoji: '😂', imagePath: '/expressions/happy-tears.png'  },
  disturbed:  { label: 'Disturbed',   emoji: '😨', imagePath: '/expressions/disturbed.png'    },
};
