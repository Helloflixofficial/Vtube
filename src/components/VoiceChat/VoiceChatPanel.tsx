// ============================================================
// components/VoiceChat/VoiceChatPanel.tsx
// Glassy translucent Host Voice Chat panel (Discord VC style)
// ============================================================

import { type FC, useState, useEffect } from 'react';
import { useVoiceStore } from '../../store/useVoiceStore';
import {
  startVoiceRoom,
  stopVoiceRoom,
  toggleHostMute,
  toggleHostDeafen,
  setPeerVolume,
  mutePeerAsHost,
  kickPeerAsHost,
  startVoiceTunnel,
  stopVoiceTunnel,
  refreshTunnelStatus,
} from '../../hooks/useVoiceChat';

const VoiceChatPanel: FC = () => {
  const panelOpen = useVoiceStore((s) => s.panelOpen);
  const setPanelOpen = useVoiceStore((s) => s.setPanelOpen);
  const roomRunning = useVoiceStore((s) => s.roomRunning);
  const localUrl = useVoiceStore((s) => s.localUrl);
  const tunnelUrl = useVoiceStore((s) => s.tunnelUrl);
  const tunnelRunning = useVoiceStore((s) => s.tunnelRunning);
  const tunnelInstalled = useVoiceStore((s) => s.tunnelInstalled);
  const myMuted = useVoiceStore((s) => s.myMuted);
  const myDeafened = useVoiceStore((s) => s.myDeafened);
  const mySpeaking = useVoiceStore((s) => s.mySpeaking);
  const peers = useVoiceStore((s) => s.peers);
  const error = useVoiceStore((s) => s.error);
  const vcSettings = useVoiceStore((s) => s.vcSettings);
  const updateVcSettings = useVoiceStore((s) => s.updateVcSettings);

  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (panelOpen) refreshTunnelStatus();
  }, [panelOpen]);

  if (!panelOpen) return null;

  const shareLink = tunnelUrl || localUrl;

  const handleCopy = () => {
    if (!shareLink) return;
    navigator.clipboard?.writeText(shareLink).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  return (
    <aside className="vc-glass-panel" aria-label="Voice Chat">
      <div className="vc-header">
        <span className="vc-title">🎙️ Voice Chat</span>
        <span className="vc-badge">{roomRunning ? `${peers.length}/6` : 'Off'}</span>
        <button type="button" className="vc-close" onClick={() => setPanelOpen(false)} aria-label="Close voice chat">
          ✕
        </button>
      </div>

      {error && <div className="vc-error">{error}</div>}

      {!roomRunning ? (
        <div className="vc-body">
          <div className="vc-field">
            <label htmlFor="vc-pw">Room Password (min 4 chars)</label>
            <input
              id="vc-pw"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Set password for friends"
              onKeyDown={(e) => { if (e.key === 'Enter' && password.trim().length >= 4) startVoiceRoom(password); }}
            />
          </div>
          <button
            type="button"
            className="btn-ui-primary"
            style={{ width: '100%' }}
            disabled={password.trim().length < 4}
            onClick={() => startVoiceRoom(password)}
          >
            Start Room
          </button>
          <p className="vc-hint">
            Audio-only Opus ({vcSettings.opusBitrateKbps} kbps). Password is stored only as an Argon2 hash in memory.
          </p>
        </div>
      ) : (
        <div className="vc-body">
          {/* Share link & tunnel */}
          <div className="vc-link-row">
            <code className="vc-link">{shareLink || 'Starting…'}</code>
            <button type="button" className="btn-ui-primary vc-mini" onClick={handleCopy}>
              {copied ? 'Copied' : 'Copy'}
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
              onClick={() => updateVcSettings({ overlayVisible: !vcSettings.overlayVisible })}
            >
              {vcSettings.overlayVisible ? 'Hide Overlay' : 'Show Overlay'}
            </button>
          </div>

          {!tunnelInstalled && (
            <div className="vc-hint">
              For friends over internet, install <code>cloudflared</code>:<br />
              <code>winget install --id Cloudflare.cloudflared</code>
            </div>
          )}

          {/* Host mute / deafen */}
          <div className="vc-btn-row">
            <button type="button" className={`btn-layer-mini ${myMuted ? 'danger' : ''}`} onClick={toggleHostMute}>
              {myMuted ? '🔇 Unmute' : '🎙️ Mute'}
            </button>
            <button type="button" className={`btn-layer-mini ${myDeafened ? 'danger' : ''}`} onClick={toggleHostDeafen}>
              {myDeafened ? '🔇 Undeafen' : '🎧 Deafen'}
            </button>
          </div>

          {/* Peer list */}
          <div className="vc-peers">
            {peers.map((p) => {
              const speaking = p.isHost ? mySpeaking : p.speaking;
              return (
                <div key={p.id} className={`vc-peer ${speaking ? 'speaking' : ''}`}>
                  <div className="vc-peer-top">
                    <div className="vc-peer-av">
                      {p.avatar ? <img src={p.avatar} alt="" /> : (p.name[0] || '?').toUpperCase()}
                    </div>
                    <span className="vc-peer-name">{p.name}{p.isHost ? ' (Host)' : ''}</span>
                    {!p.isHost && (
                      <div className="vc-peer-actions">
                        <button
                          type="button"
                          className="btn-layer-mini"
                          title={p.muted ? 'Unmute peer' : 'Mute peer'}
                          onClick={() => mutePeerAsHost(p.id, !p.muted)}
                        >
                          {p.muted ? '🔇' : '🎙️'}
                        </button>
                        <button
                          type="button"
                          className="btn-layer-mini danger"
                          title="Kick peer"
                          onClick={() => kickPeerAsHost(p.id)}
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                  {!p.isHost && (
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
                  )}
                </div>
              );
            })}
          </div>

          <button type="button" className="btn-ui-danger" style={{ width: '100%' }} onClick={stopVoiceRoom}>
            End Room
          </button>
        </div>
      )}
    </aside>
  );
};

export default VoiceChatPanel;
