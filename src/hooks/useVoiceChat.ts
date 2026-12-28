// ============================================================
// hooks/useVoiceChat.ts — Host WebRTC peer-to-peer mesh
//   - Audio-only Opus (~32 kbps mono), echo cancellation & NS
//   - Per-peer mute, deafen, kick & volume (0-150%)
//   - AnalyserNode speaking glow updated ~15 Hz (66 ms)
//   - Full cleanup on End Room or unmount (zero leaks)
// ============================================================

import { invoke } from '@tauri-apps/api/core';
import { useVoiceStore, type VoicePeer } from '../store/useVoiceStore';

interface PeerConn {
  pc: RTCPeerConnection;
  gain: GainNode | null;
  audio: HTMLAudioElement;
  analyser: AnalyserNode | null;
  data: Uint8Array<ArrayBuffer> | null;
  pendingIce: RTCIceCandidateInit[];
}

interface RoomStatusResp {
  running: boolean;
  port: number;
  localUrl: string;
  peerCount: number;
  maxPeers: number;
  hostToken: string;
}

interface TunnelStatusResp {
  installed: boolean;
  running: boolean;
  url: string;
  error: string;
}

// Singleton runtime handles so VoiceChatPanel, ChatSettingsTab & VoiceOverlay stay in sync
let ws: WebSocket | null = null;
let localStream: MediaStream | null = null;
let audioCtx: AudioContext | null = null;
let localAnalyser: AnalyserNode | null = null;
let localData: Uint8Array<ArrayBuffer> | null = null;
let speakInterval: number | undefined;
let tunnelPoll: number | undefined;
const peerConns = new Map<string, PeerConn>();

function tuneOpusSdp(sdp: string, kbps: number): string {
  const bps = Math.max(12, Math.min(64, kbps)) * 1000;
  return sdp.replace(/a=fmtp:(\d+) (.*minptime=10.*)/g, (_, pt: string, rest: string) => {
    if (rest.includes('maxaveragebitrate')) return `a=fmtp:${pt} ${rest}`;
    return `a=fmtp:${pt} ${rest};maxaveragebitrate=${bps};stereo=0;usedtx=1`;
  });
}

function send(obj: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function buildIceServers(): RTCIceServer[] {
  const s = useVoiceStore.getState().vcSettings;
  const list: RTCIceServer[] = [{ urls: s.stunUrl || 'stun:stun.l.google.com:19302' }];
  if (s.turnUrl.trim()) {
    list.push({
      urls: s.turnUrl.trim(),
      username: s.turnUsername.trim(),
      credential: s.turnCredential.trim(),
    });
  }
  return list;
}

function rmsOf(an: AnalyserNode | null, buf: Uint8Array<ArrayBuffer> | null): number {
  if (!an || !buf) return 0;
  an.getByteTimeDomainData(buf);
  let sq = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sq += v * v;
  }
  return Math.sqrt(sq / buf.length);
}

function ensureAudioCtx(): AudioContext {
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

// Optional sync to local web-vc database portal (http://127.0.0.1:4800)
const WEB_VC_API = 'http://127.0.0.1:4800/api';

function syncWebVcRoom(isActive: boolean) {
  const store = useVoiceStore.getState();
  fetch(`${WEB_VC_API}/rooms/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'default',
      hostName: store.vcSettings.displayName || 'Host',
      tunnelUrl: store.tunnelUrl || '',
      isActive,
      peerCount: store.peers.length,
    }),
  }).catch(() => {});
}

function syncWebVcProfile(p: { id: string; name: string; avatar: string; tileColor?: string }) {
  fetch(`${WEB_VC_API}/profiles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(p),
  }).catch(() => {});
}

function applyPeerVolume(id: string) {
  const store = useVoiceStore.getState();
  const conn = peerConns.get(id);
  const peer = store.peers.find((p) => p.id === id);
  if (!conn) return;
  const vol = store.myDeafened ? 0 : (peer ? peer.volume : 100) / 100;
  if (conn.gain) {
    conn.gain.gain.value = vol;
  } else {
    conn.audio.volume = Math.min(1, Math.max(0, vol));
  }
}

function closePeer(id: string) {
  const conn = peerConns.get(id);
  if (!conn) return;
  try { conn.pc.close(); } catch {}
  conn.audio.pause();
  conn.audio.srcObject = null;
  conn.audio.remove();
  peerConns.delete(id);
  useVoiceStore.getState().removePeer(id);
}

function getAudioSink(): HTMLElement {
  let sink = document.getElementById('vc-host-audio-sink');
  if (!sink) {
    sink = document.createElement('div');
    sink.id = 'vc-host-audio-sink';
    sink.style.display = 'none';
    document.body.appendChild(sink);
  }
  return sink;
}

async function flushPendingIce(conn: PeerConn) {
  if (!conn.pc.remoteDescription) return;
  while (conn.pendingIce.length > 0) {
    const c = conn.pendingIce.shift()!;
    try {
      await conn.pc.addIceCandidate(c);
    } catch {}
  }
}

function attachLocalTracks(pc: RTCPeerConnection) {
  if (!localStream) return;
  const existing = new Set(pc.getSenders().map((s) => s.track?.id).filter(Boolean));
  for (const t of localStream.getAudioTracks()) {
    if (!existing.has(t.id)) {
      pc.addTrack(t, localStream);
    }
  }
}

function createHostPeer(info: { id: string; name: string; avatar: string; isHost: boolean; muted: boolean }, createOffer: boolean): PeerConn {
  const store = useVoiceStore.getState();
  const pc = new RTCPeerConnection({ iceServers: buildIceServers() });
  const audio = document.createElement('audio');
  audio.autoplay = true;
  audio.setAttribute('playsinline', '');
  getAudioSink().appendChild(audio);
  const conn: PeerConn = { pc, gain: null, audio, analyser: null, data: null, pendingIce: [] };
  peerConns.set(info.id, conn);

  store.upsertPeer({
    id: info.id,
    name: info.name,
    avatar: info.avatar,
    isHost: info.isHost,
    muted: info.muted,
    speaking: false,
    volume: 100,
  });
  syncWebVcProfile({ id: info.id, name: info.name, avatar: info.avatar });
  syncWebVcRoom(true);

  attachLocalTracks(pc);

  pc.onicecandidate = (ev) => {
    if (ev.candidate) send({ type: 'ice', to: info.id, candidate: ev.candidate });
  };

  pc.ontrack = (ev) => {
    const stream = ev.streams[0];
    if (!stream) return;
    audio.srcObject = stream;
    audio.muted = true; // Route through Web Audio GainNode for 0-150% volume control
    try {
      const ctx = ensureAudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyser.connect(gain);
      gain.connect(ctx.destination);
      conn.gain = gain;
      conn.analyser = analyser;
      conn.data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      applyPeerVolume(info.id);
    } catch {
      audio.muted = false;
      audio.play().catch(() => {});
    }
  };

  if (createOffer) {
    pc.createOffer()
      .then(async (offer) => {
        const kbps = useVoiceStore.getState().vcSettings.opusBitrateKbps;
        offer.sdp = tuneOpusSdp(offer.sdp ?? '', kbps);
        await pc.setLocalDescription(offer);
        send({ type: 'offer', to: info.id, sdp: pc.localDescription });
      })
      .catch(() => {});
  }

  return conn;
}

function startSpeakingTimer() {
  if (speakInterval !== undefined) window.clearInterval(speakInterval);
  speakInterval = window.setInterval(() => {
    const store = useVoiceStore.getState();
    const th = store.vcSettings.speakingThreshold;

    const myNow = !store.myMuted && rmsOf(localAnalyser, localData) > th;
    if (myNow !== store.mySpeaking) store.setMySpeaking(myNow);

    for (const [id, conn] of peerConns) {
      const peer = store.peers.find((p) => p.id === id);
      if (!peer) continue;
      const now = !peer.muted && rmsOf(conn.analyser, conn.data) > th;
      if (now !== peer.speaking) store.patchPeer(id, { speaking: now });
    }
  }, 66); // ~15 Hz
}

function cleanupClient() {
  if (speakInterval !== undefined) {
    window.clearInterval(speakInterval);
    speakInterval = undefined;
  }
  if (tunnelPoll !== undefined) {
    window.clearInterval(tunnelPoll);
    tunnelPoll = undefined;
  }
  for (const id of [...peerConns.keys()]) closePeer(id);
  if (localStream) {
    localStream.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    localStream = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  localAnalyser = null;
  localData = null;
  if (ws) {
    try { ws.close(); } catch {}
    ws = null;
  }
}

export async function startVoiceRoom(password: string): Promise<void> {
  const store = useVoiceStore.getState();
  const s = store.vcSettings;
  store.setRoomInfo({ error: null });

  try {
    const status = await invoke<RoomStatusResp>('voice_start_room', {
      password,
      ice: {
        stunUrl: s.stunUrl,
        turnUrl: s.turnUrl,
        turnUsername: s.turnUsername,
        turnCredential: s.turnCredential,
      },
      port: s.port || 4790,
    });

    // Acquire host microphone
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: s.echoCancellation,
          noiseSuppression: s.noiseSuppression,
          autoGainControl: true,
        },
        video: false,
      });
      const ctx = ensureAudioCtx();
      const src = ctx.createMediaStreamSource(localStream);
      localAnalyser = ctx.createAnalyser();
      localAnalyser.fftSize = 256;
      src.connect(localAnalyser);
      localData = new Uint8Array(new ArrayBuffer(localAnalyser.fftSize));
      localStream.getAudioTracks().forEach((t) => {
        t.enabled = !store.myMuted;
        t.onended = () => {
          useVoiceStore.getState().setRoomInfo({ error: 'Host microphone disconnected.' });
        };
      });
    } catch {
      await invoke('voice_stop_room').catch(() => {});
      store.setRoomInfo({ error: 'Microphone access failed. Allow mic access in Windows Settings and try again.' });
      return;
    }

    store.setRoomInfo({
      roomRunning: true,
      port: status.port,
      localUrl: status.localUrl,
      hostToken: status.hostToken,
    });

    ws = new WebSocket(`ws://127.0.0.1:${status.port}/ws`);
    ws.onopen = () => {
      send({
        type: 'join',
        hostToken: status.hostToken,
        name: s.displayName || 'Host',
        avatar: s.avatar || '',
      });
    };
    ws.onerror = () => store.setRoomInfo({ error: 'Voice signaling connection error.' });
    ws.onmessage = async (ev) => {
      let m: Record<string, unknown>;
      try { m = JSON.parse(String(ev.data)); } catch { return; }

      if (m.type === 'error') {
        store.setRoomInfo({ error: String(m.message || 'Voice room error.') });
      } else if (m.type === 'joined') {
        store.setRoomInfo({ inCall: true, myId: String(m.id ?? '') });
        const existing = Array.isArray(m.peers) ? (m.peers as VoicePeer[]) : [];
        for (const p of existing) createHostPeer(p, true);
        startSpeakingTimer();
      } else if (m.type === 'peer-joined' && m.peer) {
        const p = m.peer as VoicePeer;
        if (p.id !== useVoiceStore.getState().myId && !peerConns.has(p.id)) {
          createHostPeer(p, false);
        }
      } else if (m.type === 'peer-left' && typeof m.id === 'string') {
        closePeer(m.id);
      } else if (m.type === 'offer' && typeof m.from === 'string') {
        let conn = peerConns.get(m.from);
        if (!conn) {
          conn = createHostPeer({ id: m.from, name: 'Guest', avatar: '', isHost: false, muted: false }, false);
        }
        attachLocalTracks(conn.pc);
        await conn.pc.setRemoteDescription(m.sdp as RTCSessionDescriptionInit);
        await flushPendingIce(conn);
        const ans = await conn.pc.createAnswer();
        ans.sdp = tuneOpusSdp(ans.sdp ?? '', useVoiceStore.getState().vcSettings.opusBitrateKbps);
        await conn.pc.setLocalDescription(ans);
        send({ type: 'answer', to: m.from, sdp: conn.pc.localDescription });
      } else if (m.type === 'answer' && typeof m.from === 'string') {
        const conn = peerConns.get(m.from);
        if (conn) {
          await conn.pc.setRemoteDescription(m.sdp as RTCSessionDescriptionInit);
          await flushPendingIce(conn);
        }
      } else if (m.type === 'ice' && typeof m.from === 'string' && m.candidate) {
        const conn = peerConns.get(m.from);
        if (conn) {
          const cand = m.candidate as RTCIceCandidateInit;
          if (conn.pc.remoteDescription) {
            conn.pc.addIceCandidate(cand).catch(() => {});
          } else {
            conn.pendingIce.push(cand);
          }
        }
      } else if (m.type === 'peer-state' && typeof m.id === 'string') {
        store.patchPeer(m.id, { muted: Boolean(m.muted) });
      } else if (m.type === 'peer-profile' && typeof m.id === 'string') {
        const patch: Partial<VoicePeer> = {};
        if (typeof m.name === 'string' && m.name.trim()) patch.name = m.name.trim();
        if (typeof m.avatar === 'string' && m.avatar) patch.avatar = m.avatar;
        store.patchPeer(m.id, patch);
        const cur = useVoiceStore.getState().peers.find((p) => p.id === m.id);
        if (cur) syncWebVcProfile({ id: cur.id, name: cur.name, avatar: cur.avatar });
      }
    };

    if (s.autoStartTunnel) {
      startVoiceTunnel().catch(() => {});
    }
  } catch (err) {
    cleanupClient();
    store.setRoomInfo({ error: err instanceof Error ? err.message : String(err) });
  }
}

export async function stopVoiceRoom(): Promise<void> {
  syncWebVcRoom(false);
  cleanupClient();
  await invoke('voice_stop_room').catch(() => {});
  useVoiceStore.getState().resetCall();
}

export function toggleHostMute(): void {
  const store = useVoiceStore.getState();
  const next = !store.myMuted;
  store.setMyMuted(next);
  if (localStream) localStream.getAudioTracks().forEach((t) => { t.enabled = !next; });
  send({ type: 'state', muted: next });
}

export function toggleHostDeafen(): void {
  const store = useVoiceStore.getState();
  const next = !store.myDeafened;
  store.setMyDeafened(next);
  for (const id of peerConns.keys()) applyPeerVolume(id);
}

export function setPeerVolume(id: string, volume: number): void {
  useVoiceStore.getState().patchPeer(id, { volume });
  applyPeerVolume(id);
}

export function mutePeerAsHost(id: string, muted: boolean): void {
  send({ type: 'hostMute', to: id, muted });
}

export function kickPeerAsHost(id: string): void {
  send({ type: 'kick', to: id });
}

export async function refreshTunnelStatus(): Promise<void> {
  try {
    const st = await invoke<TunnelStatusResp>('voice_tunnel_status');
    useVoiceStore.getState().setRoomInfo({
      tunnelInstalled: st.installed,
      tunnelRunning: st.running,
      tunnelUrl: st.url,
    });
  } catch {}
}

export async function startVoiceTunnel(): Promise<void> {
  const store = useVoiceStore.getState();
  if (!store.roomRunning) {
    store.setRoomInfo({ error: 'Start a Voice Chat room first.' });
    return;
  }
  try {
    const st = await invoke<TunnelStatusResp>('voice_start_tunnel', { port: store.port });
    store.setRoomInfo({ tunnelInstalled: st.installed, tunnelRunning: st.running, tunnelUrl: st.url, error: null });
    if (tunnelPoll !== undefined) window.clearInterval(tunnelPoll);
    tunnelPoll = window.setInterval(async () => {
      try {
        const cur = await invoke<TunnelStatusResp>('voice_tunnel_status');
        useVoiceStore.getState().setRoomInfo({
          tunnelInstalled: cur.installed,
          tunnelRunning: cur.running,
          tunnelUrl: cur.url,
        });
        if (cur.url || !cur.running) {
          if (cur.url) syncWebVcRoom(true);
          if (tunnelPoll !== undefined) {
            window.clearInterval(tunnelPoll);
            tunnelPoll = undefined;
          }
        }
      } catch {}
    }, 800);
  } catch (err) {
    store.setRoomInfo({ error: err instanceof Error ? err.message : String(err) });
  }
}

export async function stopVoiceTunnel(): Promise<void> {
  if (tunnelPoll !== undefined) {
    window.clearInterval(tunnelPoll);
    tunnelPoll = undefined;
  }
  try {
    const st = await invoke<TunnelStatusResp>('voice_stop_tunnel');
    useVoiceStore.getState().setRoomInfo({ tunnelInstalled: st.installed, tunnelRunning: false, tunnelUrl: '' });
  } catch {}
}
