// ============================================================
// components/Settings/tabs/ChatSettingsTab.tsx
// Complete Voice Chat hub inside Settings -> Chat:
//   1. Create / Start / End room, Password, Copy/Invite URL
//   2. Host Mute / Deafen + live mic speaking indicator
//   3. Connected browser guests (Mute, Kick, Volume 0-150%)
//   4. Host profile (optional, never shown on avatar screen)
//   5. Audio / Opus / Echo / Noise / Overlay size & position
//   6. Network (Port, STUN/TURN, cloudflared tunnel)
// ============================================================

import { type FC, useEffect, useRef, useState } from 'react';
import { useVoiceStore } from '../../../store/useVoiceStore';
import { compressImageFile } from '../../../utils/compressImage';
import {
  startVoiceRoom,
  stopVoiceRoom,
  toggleHostMute,
  toggleHostDeafen,
  setPeerVolume,
  mutePeerAsHost,
  kickPeerAsHost,
  refreshTunnelStatus,
  startVoiceTunnel,
  stopVoiceTunnel,
} from '../../../hooks/useVoiceChat';

const ChatSettingsTab: FC = () => {
  const vc = useVoiceStore((s) => s.vcSettings);
  const update = useVoiceStore((s) => s.updateVcSettings);
  const roomRunning = useVoiceStore((s) => s.roomRunning);
  const localUrl = useVoiceStore((s) => s.localUrl);
  const tunnelRunning = useVoiceStore((s) => s.tunnelRunning);
  const tunnelInstalled = useVoiceStore((s) => s.tunnelInstalled);
  const tunnelUrl = useVoiceStore((s) => s.tunnelUrl);
  const myMuted = useVoiceStore((s) => s.myMuted);
  const myDeafened = useVoiceStore((s) => s.myDeafened);
  const mySpeaking = useVoiceStore((s) => s.mySpeaking);
  const peers = useVoiceStore((s) => s.peers);
  const error = useVoiceStore((s) => s.error);

  const fileRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    refreshTunnelStatus();
  }, []);

  const guests = peers.filter((p) => !p.isHost);
  const shareUrl = tunnelUrl || localUrl;

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compact = await compressImageFile(file, 128, 0.82);
      update({ avatar: compact });
      setMsg('✅ Host avatar updated (128×128)');
    } catch (err) {
      setMsg(`⚠️ ${err instanceof Error ? err.message : 'Invalid image'}`);
    }
  };

  return (
    <div className="settings-content">
      {error && <div className="vc-error">{error}</div>}
      {msg && <div className="info-box" style={{ fontSize: 11 }}>{msg}</div>}

      {/* ── Room Control (moved here off avatar screen) ── */}
      <div className="settings-section">
        <div className="settings-section-title">
          Voice Room {roomRunning ? `· Live (${guests.length}/6 guests)` : '· Offline'}
        </div>

        {!roomRunning ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="vc-field">
              <label htmlFor="vc-settings-pw">Room Password (min 4 characters)</label>
              <input
                id="vc-settings-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Set password for guests"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && password.trim().length >= 4) startVoiceRoom(password);
                }}
              />
            </div>
            <button
              type="button"
              className="btn-ui-primary"
              style={{ width: '100%' }}
              disabled={password.trim().length < 4}
              onClick={() => startVoiceRoom(password)}
            >
              Start Voice Room
            </button>
            <p className="vc-hint">
              Audio-only Opus ({vc.opusBitrateKbps} kbps). Password is stored only as an Argon2 hash in memory and never put in the URL.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="vc-link-row">
              <code className="vc-link">{shareUrl || 'Starting…'}</code>
              <button type="button" className="btn-ui-primary vc-mini" onClick={handleCopy}>
                {copied ? 'Copied' : 'Invite'}
              </button>
            </div>

            <div className="vc-btn-row">
              {!tunnelRunning ? (
                <button type="button" className="btn-layer-mini" onClick={startVoiceTunnel}>
                  {tunnelInstalled ? '🌐 Public HTTPS Link' : '🌐 Enable Tunnel'}
                </button>
              ) : (
                <button type="button" className="btn-layer-mini" onClick={stopVoiceTunnel}>
                  {tunnelUrl ? 'Stop Tunnel' : 'Starting tunnel…'}
                </button>
              )}
              <button
                type="button"
                className="btn-layer-mini"
                onClick={() => update({ overlayVisible: !vc.overlayVisible })}
              >
                {vc.overlayVisible ? 'Hide Overlay' : 'Show Overlay'}
              </button>
            </div>

            <div className="vc-btn-row">
              <button
                type="button"
                className={`btn-layer-mini ${myMuted ? 'danger' : ''}`}
                onClick={toggleHostMute}
              >
                {myMuted ? '🔇 Unmute Mic' : (mySpeaking ? '🟢 Speaking…' : '🎙️ Mute Mic')}
              </button>
              <button
                type="button"
                className={`btn-layer-mini ${myDeafened ? 'danger' : ''}`}
                onClick={toggleHostDeafen}
              >
                {myDeafened ? '🔇 Undeafen' : '🎧 Deafen'}
              </button>
            </div>

            {guests.length === 0 ? (
              <p className="vc-hint">No guests joined yet. Click <strong>Invite</strong> and share the link.</p>
            ) : (
              <div className="vc-peers">
                {guests.map((p) => (
                  <div key={p.id} className={`vc-peer ${!p.muted && p.speaking ? 'speaking' : ''}`}>
                    <div className="vc-peer-top">
                      <div className="vc-peer-av">
                        {p.avatar ? <img src={p.avatar} alt="" /> : (p.name[0] || '?').toUpperCase()}
                      </div>
                      <span className="vc-peer-name">@{p.name}</span>
                      <div className="vc-peer-actions">
                        <button
                          type="button"
                          className="btn-layer-mini"
                          title={p.muted ? 'Unmute guest' : 'Mute guest'}
                          onClick={() => mutePeerAsHost(p.id, !p.muted)}
                        >
                          {p.muted ? '🔇' : '🎙️'}
                        </button>
                        <button
                          type="button"
                          className="btn-layer-mini danger"
                          title="Remove guest"
                          onClick={() => kickPeerAsHost(p.id)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <div className="vc-vol">
                      <span>Vol {p.volume}%</span>
                      <input
                        type="range"
                        min={0}
                        max={150}
                        value={p.volume}
                        onChange={(e) => setPeerVolume(p.id, Number(e.target.value))}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button type="button" className="btn-ui-danger" style={{ width: '100%' }} onClick={stopVoiceRoom}>
              End Room
            </button>
          </div>
        )}
      </div>

      {/* ── Host Profile (used in browser room only, hidden on avatar screen) ── */}
      <div className="settings-section">
        <div className="settings-section-title">Host Profile (shown in browser only)</div>
        <div className="settings-row">
          <div className="vc-peer-av" style={{ width: 40, height: 40 }}>
            {vc.avatar ? <img src={vc.avatar} alt="" /> : (vc.displayName[0] || 'H').toUpperCase()}
          </div>
          <div className="settings-row-label">
            <input
              type="text"
              className="layer-text-input"
              maxLength={24}
              value={vc.displayName}
              onChange={(e) => update({ displayName: e.target.value })}
              placeholder="Host name"
            />
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatar} style={{ display: 'none' }} />
          <button type="button" className="btn-layer-mini" style={{ flex: 'none' }} onClick={() => fileRef.current?.click()}>
            Avatar
          </button>
        </div>
      </div>

      {/* ── Speaking Overlay Controls ── */}
      <div className="settings-section">
        <div className="settings-section-title">Top-Right Guest Overlay</div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">Show Guest Overlay</span>
            <span className="settings-row-desc">Transparent, movable, browser guests only</span>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={vc.overlayVisible}
              onChange={(e) => update({ overlayVisible: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">Overlay Size</span>
            <span className="slider-value">{Math.round((vc.overlayScale ?? 1) * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.65}
            max={1.6}
            step={0.05}
            value={vc.overlayScale ?? 1}
            onChange={(e) => update({ overlayScale: Number(e.target.value) })}
          />
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => update({ overlayX: -1, overlayY: 12, overlayScale: 1, overlayMinimized: false })}
        >
          Reset to Top-Right
        </button>
      </div>

      {/* ── Audio & Codec ── */}
      <div className="settings-section">
        <div className="settings-section-title">Audio &amp; Codec</div>
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">Opus Bitrate (mono)</span>
            <span className="slider-value">{vc.opusBitrateKbps} kbps</span>
          </div>
          <input type="range" min={16} max={64} step={4} value={vc.opusBitrateKbps} onChange={(e) => update({ opusBitrateKbps: Number(e.target.value) })} />
        </div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">Echo Cancellation</span>
            <span className="settings-row-desc">Prevent speaker audio feeding back</span>
          </div>
          <label className="toggle-switch"><input type="checkbox" checked={vc.echoCancellation} onChange={(e) => update({ echoCancellation: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">Noise Suppression</span>
            <span className="settings-row-desc">Browser WebRTC voice cleanup</span>
          </div>
          <label className="toggle-switch"><input type="checkbox" checked={vc.noiseSuppression} onChange={(e) => update({ noiseSuppression: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        <div className="slider-row">
          <div className="slider-header">
            <span className="slider-label">Speaking Glow Threshold</span>
            <span className="slider-value">{Math.round(vc.speakingThreshold * 100)}%</span>
          </div>
          <input type="range" min={0.01} max={0.12} step={0.005} value={vc.speakingThreshold} onChange={(e) => update({ speakingThreshold: Number(e.target.value) })} />
        </div>
      </div>

      {/* ── Network & Tunnel ── */}
      <div className="settings-section">
        <div className="settings-section-title">Network (STUN / TURN &amp; Tunnel)</div>
        <div className="slider-row">
          <span className="slider-label">Local Server Port</span>
          <input type="number" className="layer-text-input" min={1024} max={65535} value={vc.port} onChange={(e) => update({ port: Number(e.target.value) || 4790 })} />
        </div>
        <div className="slider-row">
          <span className="slider-label">STUN Server</span>
          <input type="text" className="layer-text-input" value={vc.stunUrl} onChange={(e) => update({ stunUrl: e.target.value })} placeholder="stun:stun.l.google.com:19302" />
        </div>
        <div className="slider-row">
          <span className="slider-label">Optional TURN URL</span>
          <input type="text" className="layer-text-input" value={vc.turnUrl} onChange={(e) => update({ turnUrl: e.target.value })} placeholder="turn:your-server:3478" />
          <input type="text" className="layer-text-input" value={vc.turnUsername} onChange={(e) => update({ turnUsername: e.target.value })} placeholder="TURN username" />
          <input type="password" className="layer-text-input" value={vc.turnCredential} onChange={(e) => update({ turnCredential: e.target.value })} placeholder="TURN password" />
        </div>
        <div className="settings-row">
          <div className="settings-row-label">
            <span className="settings-row-title">Auto-start HTTPS Tunnel</span>
            <span className="settings-row-desc">Runs cloudflared when room starts</span>
          </div>
          <label className="toggle-switch"><input type="checkbox" checked={vc.autoStartTunnel} onChange={(e) => update({ autoStartTunnel: e.target.checked })} /><span className="toggle-slider" /></label>
        </div>
        <div className="vc-btn-row">
          <button type="button" className="btn-layer-mini" onClick={refreshTunnelStatus}>
            {tunnelInstalled ? '✓ cloudflared Ready' : 'Check cloudflared'}
          </button>
          {roomRunning && (
            <button type="button" className="btn-layer-mini" onClick={tunnelRunning ? stopVoiceTunnel : startVoiceTunnel}>
              {tunnelRunning ? 'Stop Tunnel' : 'Start Tunnel'}
            </button>
          )}
        </div>
        {tunnelUrl && <div className="vc-hint">Public link: <code>{tunnelUrl}</code></div>}
        {!tunnelInstalled && (
          <div className="vc-hint">Install tunnel: <code>winget install --id Cloudflare.cloudflared</code></div>
        )}
      </div>
    </div>
  );
};

export default ChatSettingsTab;
