// ============================================================
// types/index.ts
// ============================================================

import { DEFAULT_MY_EYES, type MyEyesSettings } from './eyes';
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

// ============================================================
// Advanced Layered Character System
// ============================================================

export type LayerType = 
  | 'background'    // Behind character
  | 'body'          // Base body/torso
  | 'neck'          // Neck
  | 'head'          // Head base
  | 'ears'          // Ears (if any)
  | 'hair_back'     // Hair behind head
  | 'eyes_base'     // Eye whites/base
  | 'eyes_pupils'   // Eye pupils (can track)
  | 'eyebrows'      // Eyebrows
  | 'nose'          // Nose
  | 'mouth_closed'  // Mouth when not talking
  | 'mouth_open'    // Mouth when talking
  | 'blush'         // Blush overlay
  | 'hair_front'    // Hair in front
  | 'accessories'   // Glasses, hat, etc.
  | 'effects'       // Special effects layer
  | 'overlay';      // Top overlay

export type AnimationState = 'idle' | 'talking' | 'blinking' | 'surprised' | 'happy';

export interface CharacterLayer {
  id: string;
  name: string;
  type: LayerType;
  src: string;
  enabled: boolean;
  opacity: number;           // 0-100
  zIndex: number;            // Layer order (higher = front)
  offsetX: number;           // Position adjustment
  offsetY: number;
  scale: number;             // Size multiplier (0.1 - 3.0)
  rotation: number;          // Rotation in degrees
  flipX: boolean;
  flipY: boolean;
  
  // Animation properties
  animateOnTalk?: boolean;   // Animate when speaking
  animateOnBlink?: boolean;  // Animate when blinking
  animateOnHappy?: boolean;  // Animate on happy expression
  hideWhenTalking?: boolean; // Hide this layer when talking (e.g., closed mouth)
  showWhenTalking?: boolean; // Only show when talking (e.g., open mouth)
  
  // Advanced animations
  bobWhenTalking?: boolean;  // Bob up/down when talking
  bobAmount?: number;        // How much to bob (pixels)
  breatheIdle?: boolean;     // Breathing animation when idle
  trackEyes?: boolean;       // Follow mouse cursor
  blendMode?: 'normal' | 'multiply' | 'screen' | 'overlay';
}

export interface CharacterPreset {
  id: string;
  name: string;
  description: string;
  thumbnail?: string;
  layers: CharacterLayer[];
  createdAt: number;
}

// Default bundled character layers (work identically on any PC with zero setup)
export const DEFAULT_CHARACTER_LAYERS: CharacterLayer[] = [
  { id: 'layer-0', name: 'Body',             type: 'body',         src: '/default-avatar/body.png',          enabled: true, opacity: 100, zIndex: 10, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false, breatheIdle: true },
  { id: 'layer-1', name: 'Head Base',        type: 'head',         src: '/default-avatar/scul.webp',         enabled: true, opacity: 100, zIndex: 21, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false, bobWhenTalking: true, bobAmount: 3 },
  { id: 'layer-6', name: 'Ears',             type: 'ears',         src: '/default-avatar/Ears.png',          enabled: true, opacity: 100, zIndex: 31, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false },
  { id: 'layer-3', name: 'Eyes (Open)',      type: 'eyes_base',    src: '/default-avatar/opn%20eyes.webp',   enabled: true, opacity: 100, zIndex: 43, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false, animateOnBlink: true },
  { id: 'layer-2', name: 'Eyes (Closed)',    type: 'eyes_base',    src: '/default-avatar/clsoeyes.webp',     enabled: true, opacity: 100, zIndex: 44, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false, animateOnBlink: true, hideWhenTalking: true },
  { id: 'layer-4', name: 'Mouth (Closed)',   type: 'mouth_closed', src: '/default-avatar/Mouth.webp',        enabled: true, opacity: 100, zIndex: 48, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false, hideWhenTalking: true },
  { id: 'layer-5', name: 'Mouth (Speaking)', type: 'mouth_open',   src: '/default-avatar/Speaking.webp',     enabled: true, opacity: 100, zIndex: 50, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false, showWhenTalking: true },
  { id: 'layer-7', name: 'Hair',             type: 'hair_front',   src: '/default-avatar/hair.png',          enabled: true, opacity: 100, zIndex: 57, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false },
  { id: 'layer-8', name: 'Hari part',        type: 'hair_front',   src: '/default-avatar/hari%20part.png',   enabled: true, opacity: 100, zIndex: 58, offsetX: 0, offsetY: 0, scale: 1, rotation: 0, flipX: false, flipY: false },
];

// Legacy support
export interface AvatarLayer {
  id: string;
  name: string;
  role: 'default' | 'talking';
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
  backgroundImage?:  string; // optional custom background image
  backgroundImageFit?: 'cover' | 'contain';
  sensitivity:       Sensitivity;
  autoStartCamera:   boolean;
  headlessMode:      boolean;
  micEnabled:             boolean;
  micDeviceId?:           string; // selected audio input device (earphone/headset/PC)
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
  autoSaveEnabled?:       boolean; // auto-persist every change immediately
  lockPosition?:          boolean; // lock drag/zoom/opacity gestures
  obsMode?:               boolean; // clean character-only OBS output
  onionSkinEnabled?:      boolean;
  avatarOffsetX:          number;
  avatarOffsetY:     number;
  customImages:           Record<Expression, string>;
  speakingImage?:         string; // optional dedicated talking image (Frame 1)
  speakingImage2?:        string; // optional second talking frame (alternates while speaking)
  defaultImages?:         string[]; // 5 quick-select default image slots on the left side
  avatarLayers?:          AvatarLayer[]; // ordered PNG layer list (top item = frontmost)
  characterLayers?:       CharacterLayer[]; // NEW: Advanced layered character system
  myEyes?:                MyEyesSettings;   // Optional separate left/right eye rig
  characterPresetsData?:  CharacterPreset[]; // Saved character presets
  useAdvancedLayers?:     boolean; // Toggle between simple and advanced layer mode
  cameraMouthTrigger:     boolean;
  eyesMovementsEnabled?:  boolean; // OFF by default for lower CPU
}

export const DEFAULT_SETTINGS: AppSettings = {
  cameraDeviceId:    '',
  showCameraPreview: true,
  alwaysOnTop:       false,
  avatarScale:       1.0,
  backgroundColor:   'transparent',
  backgroundImage:   '/default-avatar/BG.webp',
  backgroundImageFit: 'cover',
  sensitivity: {
    mouthOpen:  0.20,   // 20% jaw open = disturbed (shock)
    smile:      0.15,   // 15% smile corners = happy
    surprise:   0.20,   // 20% brow raise = disturbed (surprised)
    blinkThreshold: 0.30, // eye squint threshold for happy tears
  },
  autoStartCamera: true,
  headlessMode:    false,
  micEnabled:             true,
  micDeviceId:            '',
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
  autoSaveEnabled:        true,
  lockPosition:           false,
  obsMode:                false,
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
  characterLayers: DEFAULT_CHARACTER_LAYERS,
  myEyes: DEFAULT_MY_EYES,
  characterPresetsData: [],
  useAdvancedLayers: false, // Start with simple mode, users can enable advanced
  cameraMouthTrigger: false,
  eyesMovementsEnabled: false,
};

export const EXPRESSION_META: Record<Expression, { label: string; emoji: string; imagePath: string }> = {
  normal:     { label: 'Normal',      emoji: '😐', imagePath: '/expressions/normal-face.png' },
  happy:      { label: 'Happy',       emoji: '😊', imagePath: '/expressions/happy.png'        },
  happyTears: { label: 'Happy Tears', emoji: '😂', imagePath: '/expressions/happy-tears.png'  },
  disturbed:  { label: 'Disturbed',   emoji: '😨', imagePath: '/expressions/disturbed.png'    },
};
