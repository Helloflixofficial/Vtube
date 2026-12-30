// ============================================================
// store/useVoiceStore.ts — Live Voice Chat state (in-memory)
// ============================================================

import { create } from 'zustand';
import { DEFAULT_VOICE_SETTINGS, type VoiceChatSettings } from '../types/voiceChat';

export interface VoicePeer {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  muted: boolean;
  speaking: boolean;
  reconnecting?: boolean;
  volume: number; // 0 - 150 (%)
}

const VC_SETTINGS_KEY = 'png-vtuber-voice-settings-v1';

function loadVoiceSettings(): VoiceChatSettings {
  try {
    const raw = localStorage.getItem(VC_SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_VOICE_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {}
  return DEFAULT_VOICE_SETTINGS;
}

function saveVoiceSettings(s: VoiceChatSettings) {
  try {
    localStorage.setItem(VC_SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

interface VoiceState {
  vcSettings: VoiceChatSettings;
  panelOpen: boolean;
  roomRunning: boolean;
  inCall: boolean;
  port: number;
  localUrl: string;
  tunnelUrl: string;
  tunnelRunning: boolean;
  tunnelInstalled: boolean;
  hostToken: string;
  myId: string;
  myMuted: boolean;
  myDeafened: boolean;
  mySpeaking: boolean;
  peers: VoicePeer[];
  error: string | null;

  updateVcSettings: (patch: Partial<VoiceChatSettings>) => void;
  setPanelOpen: (v: boolean) => void;
  setRoomInfo: (patch: Partial<Pick<VoiceState, 'roomRunning' | 'inCall' | 'port' | 'localUrl' | 'tunnelUrl' | 'tunnelRunning' | 'tunnelInstalled' | 'hostToken' | 'myId' | 'error'>>) => void;
  setMyMuted: (v: boolean) => void;
  setMyDeafened: (v: boolean) => void;
  setMySpeaking: (v: boolean) => void;
  setPeers: (peers: VoicePeer[]) => void;
  upsertPeer: (peer: VoicePeer) => void;
  removePeer: (id: string) => void;
  patchPeer: (id: string, patch: Partial<VoicePeer>) => void;
  resetCall: () => void;
}

export const useVoiceStore = create<VoiceState>((set, get) => ({
  vcSettings: loadVoiceSettings(),
  panelOpen: false,
  roomRunning: false,
  inCall: false,
  port: 4790,
  localUrl: '',
  tunnelUrl: '',
  tunnelRunning: false,
  tunnelInstalled: false,
  hostToken: '',
  myId: '',
  myMuted: false,
  myDeafened: false,
  mySpeaking: false,
  peers: [],
  error: null,

  updateVcSettings: (patch) => {
    const next = { ...get().vcSettings, ...patch };
    saveVoiceSettings(next);
    set({ vcSettings: next });
  },
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  setRoomInfo: (patch) => set(patch),
  setMyMuted: (myMuted) => set({ myMuted }),
  setMyDeafened: (myDeafened) => set({ myDeafened }),
  setMySpeaking: (mySpeaking) => set({ mySpeaking }),
  setPeers: (peers) => set({ peers }),
  upsertPeer: (peer) => {
    const list = get().peers;
    const exists = list.some((p) => p.id === peer.id);
    set({ peers: exists ? list.map((p) => (p.id === peer.id ? { ...p, ...peer } : p)) : [...list, peer] });
  },
  removePeer: (id) => set({ peers: get().peers.filter((p) => p.id !== id) }),
  patchPeer: (id, patch) => set({ peers: get().peers.map((p) => (p.id === id ? { ...p, ...patch } : p)) }),
  resetCall: () =>
    set({
      roomRunning: false,
      inCall: false,
      port: 4790,
      localUrl: '',
      tunnelUrl: '',
      tunnelRunning: false,
      hostToken: '',
      myId: '',
      mySpeaking: false,
      peers: [],
      error: null,
    }),
}));
