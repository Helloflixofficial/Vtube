// ============================================================
// hooks/useVoiceChat.ts — Host WebRTC peer-to-peer mesh
//   - Audio-only Opus (~32 kbps mono), echo cancellation & NS
//   - Per-peer mute, deafen, kick & volume (0-150%)
//   - AnalyserNode speaking glow updated ~15 Hz (66 ms)
//   - Full cleanup on End Room or unmount (zero leaks)
// ============================================================

import { useVoiceStore, type VoicePeer } from '../store/useVoiceStore';
import { useAppStore } from '../store/useAppStore';

interface PeerConn {
  pc: RTCPeerConnection;
  gain: GainNode | null;
  audio: HTMLAudioElement;
  analyser: AnalyserNode | null;
  data: Uint8Array<ArrayBuffer> | null;
  pendingIce: RTCIceCandidateInit[];
}

// Singleton runtime handles so ChatSettingsTab & VoiceOverlay stay in sync
let ws: WebSocket | null = null;
let localStream: MediaStream | null = null;
let audioCtx: AudioContext | null = null;
let localAnalyser: AnalyserNode | null = null;
let localData: Uint8Array<ArrayBuffer> | null = null;
let speakInterval: number | undefined;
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
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// Unlock audio output on ANY pointer/key interaction inside the host window
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    for (const [id, conn] of peerConns) {
      if (conn.audio.srcObject && conn.audio.paused && !conn.audio.muted) {
        conn.audio.play().catch(() => {});
      }
      applyPeerVolume(id);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

// Optional sync to local web-vc database portal is disabled when unused to avoid
// failed localhost fetches & console noise on low-end machines.
function syncWebVcRoom(_isActive: boolean) {}
function syncWebVcProfile(_p: { id: string; name: string; avatar: string; tileColor?: string }) {}

function applyPeerVolume(id: string) {
  const store = useVoiceStore.getState();
  const conn = peerConns.get(id);
  const peer = store.peers.find((p) => p.id === id);
  if (!conn) return;
  const vol = store.myDeafened ? 0 : (peer ? peer.volume : 100) / 100;
  // Use AudioContext GainNode as the primary output when running (supports 0-150% boost);
  // keep DOM <audio> active as fallback if AudioContext is suspended/unavailable.
  if (conn.gain && audioCtx && audioCtx.state === 'running') {
    conn.audio.muted = true;
    conn.gain.gain.value = vol;
  } else {
    if (conn.gain) conn.gain.gain.value = 0;
    conn.audio.muted = store.myDeafened || vol <= 0;
    conn.audio.volume = Math.min(1, Math.max(0, vol));
    if (conn.audio.srcObject && conn.audio.paused && !conn.audio.muted) {
      conn.audio.play().catch(() => {});
    }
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

  pc.oniceconnectionstatechange = () => {
    const st = pc.iceConnectionState;
    if (st === 'failed' || st === 'disconnected') {
      try { pc.restartIce(); } catch {}
    }
  };

  pc.ontrack = (ev) => {
    const stream = ev.streams[0] || new MediaStream([ev.track]);
    audio.srcObject = stream;
    audio.muted = false;
    audio.volume = store.myDeafened ? 0 : 1;
    audio.play().catch(() => {});
    try {
      const ctx = ensureAudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      conn.analyser = analyser;
      conn.data = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      const gain = ctx.createGain();
      gain.gain.value = store.myDeafened ? 0 : 1;
      analyser.connect(gain);
      gain.connect(ctx.destination);
      conn.gain = gain;
      ctx.resume().then(() => applyPeerVolume(info.id)).catch(() => {});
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
    if (document.hidden) return;
    const store = useVoiceStore.getState();
    const th = store.vcSettings.speakingThreshold;

    const myNow = !store.myMuted && rmsOf(localAnalyser, localData) > th;
    if (myNow !== store.mySpeaking) store.setMySpeaking(myNow);

    if (peerConns.size === 0) return;
    for (const [id, conn] of peerConns) {
      const peer = store.peers.find((p) => p.id === id);
      if (!peer) continue;
      const now = !peer.muted && rmsOf(conn.analyser, conn.data) > th;
      if (now !== peer.speaking) store.patchPeer(id, { speaking: now });
    }
  }, 80); // ~12.5 Hz — crisp speaking glow with lower CPU overhead
}

function cleanupClient() {
  if (speakInterval !== undefined) {
    window.clearInterval(speakInterval);
    speakInterval = undefined;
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

let activeWorkerUrl: string | null = null;
let activeHostToken = '';

function normalizeWorkerUrl(raw: string): string {
  const s = (raw || '').trim().replace(/\/+$/, '');
  if (!s) return '';
  if (/^https:\/\//i.test(s) || /^http:\/\/127\.0\.0\.1|^http:\/\/localhost/i.test(s)) return s;
  return `https://${s}`;
}

export async function startVoiceRoom(password: string): Promise<void> {
  const store = useVoiceStore.getState();
  const s = store.vcSettings;
  store.setRoomInfo({ error: null });

  const workerBase = normalizeWorkerUrl(s.workerUrl) || 'https://vtube-vc-worker.shboby71.workers.dev';

  try {
    // Cloud mode: permanent Cloudflare Worker + Durable Object (no local server, no cloudflared!)
    const resp = await fetch(`${workerBase}/api/room/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password,
        ice: {
          stunUrl: s.stunUrl,
          turnUrl: s.turnUrl,
          turnUsername: s.turnUsername,
          turnCredential: s.turnCredential,
        },
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as { hostToken?: string; error?: string };
    if (!resp.ok || !data.hostToken) {
      throw new Error(data.error || `Cloudflare Worker returned HTTP ${resp.status}`);
    }
    activeWorkerUrl = workerBase;
    activeHostToken = data.hostToken;
    const hostToken = data.hostToken;
    const shareUrl = workerBase;
    const roomPort = s.port || 4790;
    const wsUrl = workerBase.replace(/^http/i, 'ws') + '/ws';

    // Acquire host microphone (honors user's selected mic / Bluetooth headset!)
    const selectedMic = useAppStore.getState().settings.micDeviceId || '';
    try {
      const baseConstraints: MediaTrackConstraints = {
        echoCancellation: s.echoCancellation,
        noiseSuppression: s.noiseSuppression,
        autoGainControl: true,
        ...(selectedMic ? { deviceId: { exact: selectedMic } } : {}),
      };
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: baseConstraints, video: false });
      } catch {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: selectedMic ? { deviceId: { exact: selectedMic } } : true,
          video: false,
        });
      }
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
      if (activeWorkerUrl) {
        await fetch(`${activeWorkerUrl}/api/room/stop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hostToken: activeHostToken }),
        }).catch(() => {});
        activeWorkerUrl = null;
      }
      store.setRoomInfo({ error: 'Microphone access failed. Allow mic access in Windows Settings and try again.' });
      return;
    }

    store.setRoomInfo({
      roomRunning: true,
      port: roomPort,
      localUrl: shareUrl,
      tunnelUrl: workerBase ? shareUrl : '',
      tunnelRunning: false,
      hostToken,
    });

    ws = new WebSocket(wsUrl);
    ws.onopen = () => {
      send({
        type: 'join',
        hostToken,
        clientId: 'host',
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
      } else if (m.type === 'peer-reconnecting' && typeof m.id === 'string') {
        // Keep guest slot visible with loading spinner instead of removing them!
        store.patchPeer(m.id, { reconnecting: Boolean(m.reconnecting), speaking: false });
      } else if (m.type === 'peer-reconnected' && typeof m.id === 'string' && m.peer) {
        const p = m.peer as VoicePeer;
        store.patchPeer(m.id, { reconnecting: false, name: p.name, avatar: p.avatar, muted: p.muted });
        // Recreate peer connection cleanly if old PC broke during network drop
        const old = peerConns.get(m.id);
        if (old && (old.pc.iceConnectionState === 'failed' || old.pc.iceConnectionState === 'closed' || old.pc.iceConnectionState === 'disconnected')) {
          try { old.pc.close(); } catch {}
          old.audio.srcObject = null;
          old.audio.remove();
          peerConns.delete(m.id);
          createHostPeer(p, false);
        }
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

  } catch (err) {
    cleanupClient();
    store.setRoomInfo({ error: err instanceof Error ? err.message : String(err) });
  }
}

export async function stopVoiceRoom(): Promise<void> {
  syncWebVcRoom(false);
  send({ type: 'leave' });
  cleanupClient();
  if (activeWorkerUrl) {
    const url = activeWorkerUrl;
    const tok = activeHostToken;
    activeWorkerUrl = null;
    activeHostToken = '';
    await fetch(`${url}/api/room/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hostToken: tok }),
    }).catch(() => {});
  }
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

// Local tunnel removed — Cloudflare Worker provides a permanent HTTPS URL directly.
export async function refreshTunnelStatus(): Promise<void> {}
export async function startVoiceTunnel(): Promise<void> {}
export async function stopVoiceTunnel(): Promise<void> {}
