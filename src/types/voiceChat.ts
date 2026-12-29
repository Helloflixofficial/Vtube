// ============================================================
// types/voiceChat.ts — Settings for Voice Chat & Overlay
// ============================================================

export interface VoiceChatSettings {
  displayName: string;
  avatar: string;
  port: number;
  opusBitrateKbps: number;   // default 32 kbps mono
  echoCancellation: boolean;
  noiseSuppression: boolean;
  stunUrl: string;
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
  speakingThreshold: number; // 0.01 - 0.15 RMS
  overlayVisible: boolean;
  overlayX: number;          // -1 = auto top-right
  overlayY: number;
  overlayScale: number;      // 0.65 - 1.6
  overlayMinimized: boolean;
  autoStartTunnel: boolean;
  workerUrl: string;         // Optional permanent Cloudflare Worker HTTPS URL
}

export const DEFAULT_VOICE_SETTINGS: VoiceChatSettings = {
  displayName: 'Host',
  avatar: '',
  port: 4790,
  opusBitrateKbps: 32,
  echoCancellation: true,
  noiseSuppression: true,
  stunUrl: 'stun:stun.l.google.com:19302',
  turnUrl: '',
  turnUsername: '',
  turnCredential: '',
  speakingThreshold: 0.03,
  overlayVisible: true,
  overlayX: -1,
  overlayY: 12,
  overlayScale: 1,
  overlayMinimized: false,
  autoStartTunnel: false,
  workerUrl: 'https://vtube-vc-worker.shboby71.workers.dev',
};
