// ============================================================
// vc-worker/src/index.ts — Cloudflare Worker + Durable Object
// Permanent HTTPS Voice Chat signaling server & Discord VC page
//   - Zero laptop server or cloudflared.exe required
//   - Max 6 peers including host, enforced in VoiceRoom DO
//   - Password stored only as salted PBKDF2-SHA256 hash
//   - Per-IP rate limiting (5 fails / 60s)
//   - Validates names & 128x128 avatars; wipes state on End Room
// ============================================================

import { DurableObject } from 'cloudflare:workers';

export interface Env {
  VOICE_ROOM: DurableObjectNamespace<VoiceRoom>;
  ASSETS: Fetcher;
}

interface PeerInfo {
  id: string;
  name: string;
  avatar: string;
  isHost: boolean;
  muted: boolean;
}

interface PeerConn {
  ws: WebSocket;
  info: PeerInfo;
}

interface IceConfig {
  stunUrl: string;
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
}

interface PasswordRecord {
  saltHex: string;
  hashHex: string;
}

const MAX_PEERS = 6;
const MAX_NAME_LEN = 24;
const MAX_AVATAR_BYTES = 120 * 1024;
const RATE_LIMIT_MAX_FAILS = 5;
const RATE_LIMIT_WINDOW_MS = 60_000;
const PBKDF2_ITERATIONS = 100_000;

function randomHex(bytes = 16): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashPassword(password: string, saltHex?: string): Promise<PasswordRecord> {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  const hashHex = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
  const finalSaltHex = Array.from(salt, (b) => b.toString(16).padStart(2, '0')).join('');
  return { saltHex: finalSaltHex, hashHex };
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sanitizeName(raw: unknown): string | null {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, MAX_NAME_LEN);
  return cleaned.length > 0 ? cleaned : null;
}

function validateAvatar(raw: unknown): string | null {
  const s = String(raw ?? '');
  if (!s) return '';
  if (s.length > MAX_AVATAR_BYTES) return null;
  if (
    !s.startsWith('data:image/png;base64,') &&
    !s.startsWith('data:image/jpeg;base64,') &&
    !s.startsWith('data:image/webp;base64,')
  ) {
    return null;
  }
  return s;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore closed sockets
  }
}

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    },
  });
}

export class VoiceRoom extends DurableObject<Env> {
  private roomOpen = false;
  private hostToken = '';
  private passwordRec: PasswordRecord | null = null;
  private ice: IceConfig = {
    stunUrl: 'stun:stun.l.google.com:19302',
    turnUrl: '',
    turnUsername: '',
    turnCredential: '',
  };
  private peers = new Map<string, PeerConn>();
  private failLog = new Map<string, number[]>();

  private broadcast(payload: unknown, excludeId?: string): void {
    const raw = JSON.stringify(payload);
    for (const [id, peer] of this.peers) {
      if (id === excludeId) continue;
      try {
        peer.ws.send(raw);
      } catch {
        // Ignore closed socket
      }
    }
  }

  private isRateLimited(ip: string, now: number): boolean {
    const list = (this.failLog.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    this.failLog.set(ip, list);
    return list.length >= RATE_LIMIT_MAX_FAILS;
  }

  private recordFailure(ip: string, now: number): void {
    const list = (this.failLog.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    list.push(now);
    this.failLog.set(ip, list);
  }

  private clearRoom(): void {
    this.broadcast({ type: 'room-ended' });
    for (const [, peer] of this.peers) {
      try {
        peer.ws.close(1000, 'Room ended');
      } catch {
        // Ignore
      }
    }
    this.peers.clear();
    this.failLog.clear();
    this.roomOpen = false;
    this.hostToken = '';
    this.passwordRec = null;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return jsonResp({ ok: true });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return jsonResp({
        ok: true,
        roomOpen: this.roomOpen,
        peerCount: this.peers.size,
        maxPeers: MAX_PEERS,
      });
    }

    if (url.pathname === '/api/room/start' && request.method === 'POST') {
      let body: { password?: string; ice?: Partial<IceConfig> };
      try {
        body = (await request.json()) as { password?: string; ice?: Partial<IceConfig> };
      } catch {
        return jsonResp({ error: 'Invalid JSON body.' }, 400);
      }
      const pw = String(body.password ?? '').trim();
      if (pw.length < 4) {
        return jsonResp({ error: 'Room password must be at least 4 characters.' }, 400);
      }

      this.clearRoom();
      this.passwordRec = await hashPassword(pw);
      this.hostToken = `h_${randomHex(16)}`;
      this.roomOpen = true;
      this.ice = {
        stunUrl: String(body.ice?.stunUrl || 'stun:stun.l.google.com:19302'),
        turnUrl: String(body.ice?.turnUrl || ''),
        turnUsername: String(body.ice?.turnUsername || ''),
        turnCredential: String(body.ice?.turnCredential || ''),
      };

      return jsonResp({
        running: true,
        hostToken: this.hostToken,
        peerCount: 0,
        maxPeers: MAX_PEERS,
      });
    }

    if (url.pathname === '/api/room/stop' && request.method === 'POST') {
      let body: { hostToken?: string } = {};
      try {
        body = (await request.json()) as { hostToken?: string };
      } catch {
        // Ignore
      }
      if (this.roomOpen && body.hostToken !== this.hostToken) {
        return jsonResp({ error: 'Unauthorized.' }, 403);
      }
      this.clearRoom();
      return jsonResp({ running: false });
    }

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket upgrade', { status: 426 });
      }
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      this.attachSocket(server, ip);
      return new Response(null, { status: 101, webSocket: client });
    }

    return jsonResp({ error: 'Not found' }, 404);
  }

  private attachSocket(ws: WebSocket, ip: string): void {
    let myId: string | null = null;
    let amHost = false;

    ws.addEventListener('message', async (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'join') {
        if (myId) return;
        if (!this.roomOpen) {
          sendJson(ws, { type: 'error', code: 'room-closed', message: 'No active room right now.' });
          return;
        }

        const cleanName = sanitizeName(msg.name);
        if (!cleanName) {
          sendJson(ws, { type: 'error', code: 'bad-name', message: 'Please enter a valid name.' });
          return;
        }

        const cleanAvatar = validateAvatar(msg.avatar);
        if (cleanAvatar === null) {
          sendJson(ws, { type: 'error', code: 'bad-avatar', message: 'Invalid or oversized avatar image.' });
          return;
        }

        const incomingHostToken = String(msg.hostToken ?? msg.host_token ?? '');
        const isHostJoin = incomingHostToken.length > 0 && incomingHostToken === this.hostToken;

        if (!isHostJoin && this.isRateLimited(ip, Date.now())) {
          sendJson(ws, {
            type: 'error',
            code: 'rate-limited',
            message: 'Too many wrong password attempts. Please wait a minute.',
          });
          ws.close(1008, 'Rate limited');
          return;
        }

        if (this.peers.size >= MAX_PEERS) {
          sendJson(ws, { type: 'error', code: 'room-full', message: 'Room is full (max 6 people).' });
          ws.close(1008, 'Room full');
          return;
        }

        if (!isHostJoin) {
          if (!this.passwordRec) {
            sendJson(ws, { type: 'error', code: 'room-closed', message: 'Room password unavailable.' });
            return;
          }
          const attempt = await hashPassword(String(msg.password ?? '').trim(), this.passwordRec.saltHex);
          if (!timingSafeEqualHex(attempt.hashHex, this.passwordRec.hashHex)) {
            this.recordFailure(ip, Date.now());
            sendJson(ws, { type: 'error', code: 'bad-password', message: 'Incorrect room password.' });
            return;
          }
        }

        myId = `p_${randomHex(8)}`;
        amHost = isHostJoin;

        const existingPeers = Array.from(this.peers.values()).map((p) => p.info);
        const info: PeerInfo = {
          id: myId,
          name: cleanName,
          avatar: cleanAvatar,
          isHost: amHost,
          muted: false,
        };

        this.peers.set(myId, { ws, info });
        sendJson(ws, { type: 'joined', id: myId, isHost: amHost, peers: existingPeers, ice: this.ice });
        this.broadcast({ type: 'peer-joined', peer: info }, myId);
        return;
      }

      if (!myId) return;

      if (type === 'offer' || type === 'answer') {
        const to = String(msg.to ?? '');
        const target = this.peers.get(to);
        if (target) sendJson(target.ws, { type, from: myId, sdp: msg.sdp });
        return;
      }

      if (type === 'ice') {
        const to = String(msg.to ?? '');
        const target = this.peers.get(to);
        if (target) sendJson(target.ws, { type: 'ice', from: myId, candidate: msg.candidate });
        return;
      }

      if (type === 'state') {
        const muted = Boolean(msg.muted);
        const me = this.peers.get(myId);
        if (me) me.info.muted = muted;
        this.broadcast({ type: 'peer-state', id: myId, muted }, myId);
        return;
      }

      if (type === 'profile') {
        const me = this.peers.get(myId);
        if (!me) return;
        const n = sanitizeName(msg.name);
        const a = validateAvatar(msg.avatar);
        if (n) me.info.name = n;
        if (a !== null && a !== '') me.info.avatar = a;
        this.broadcast({ type: 'peer-profile', id: myId, name: me.info.name, avatar: me.info.avatar });
        return;
      }

      if (type === 'hostMute' && amHost) {
        const to = String(msg.to ?? '');
        const muted = Boolean(msg.muted);
        const target = this.peers.get(to);
        if (target) {
          target.info.muted = muted;
          sendJson(target.ws, { type: 'force-mute', muted });
          this.broadcast({ type: 'peer-state', id: to, muted });
        }
        return;
      }

      if (type === 'kick' && amHost) {
        const to = String(msg.to ?? '');
        const target = this.peers.get(to);
        if (target) {
          sendJson(target.ws, { type: 'kicked' });
          try {
            target.ws.close(1000, 'Kicked by host');
          } catch {
            // Ignore
          }
          this.peers.delete(to);
          this.broadcast({ type: 'peer-left', id: to });
        }
      }
    });

    const onDisconnect = () => {
      if (!myId) return;
      const leftId = myId;
      myId = null;
      if (this.peers.delete(leftId)) {
        if (amHost) {
          this.clearRoom();
        } else {
          this.broadcast({ type: 'peer-left', id: leftId });
        }
      }
    };

    ws.addEventListener('close', onDisconnect);
    ws.addEventListener('error', onDisconnect);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (
      url.pathname === '/ws' ||
      url.pathname === '/health' ||
      url.pathname.startsWith('/api/room/')
    ) {
      const stub = env.VOICE_ROOM.getByName('main');
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
