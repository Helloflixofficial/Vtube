// ============================================================
// components/VoiceChat/VoiceOverlay.tsx
// Transparent top-right guest-only VC overlay (max 6 guests).
// Pastel rounded-square avatar tiles, green speaking border,
// @name label, mute/kick/invite actions, movable, resizable,
// and minimizable. Host profile is never shown here.
// ============================================================

import { type FC, useRef, useState } from 'react';
import { useVoiceStore } from '../../store/useVoiceStore';
import { mutePeerAsHost, kickPeerAsHost } from '../../hooks/useVoiceChat';

const PASTEL_COLORS = ['#9ed2f0', '#f5b8d1', '#b8e8b0', '#c8b8f5', '#f9d89c', '#a8e0d8'];

function colorForId(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PASTEL_COLORS[h % PASTEL_COLORS.length];
}

const VoiceOverlay: FC = () => {
  const roomRunning = useVoiceStore((s) => s.roomRunning);
  const peers = useVoiceStore((s) => s.peers);
  const localUrl = useVoiceStore((s) => s.localUrl);
  const tunnelUrl = useVoiceStore((s) => s.tunnelUrl);
  const vcSettings = useVoiceStore((s) => s.vcSettings);
  const updateVcSettings = useVoiceStore((s) => s.updateVcSettings);

  const dragging = useRef(false);
  const startPtr = useRef({ x: 0, y: 0 });
  const startPos = useRef({ x: 0, y: 0 });
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [copied, setCopied] = useState(false);

  // Only browser guests — host profile is intentionally hidden on avatar screen
  const guests = peers.filter((p) => !p.isHost).slice(0, 6);

  if (!roomRunning || !vcSettings.overlayVisible) return null;

  const shareUrl = tunnelUrl || localUrl;
  const scale = Math.min(1.6, Math.max(0.65, vcSettings.overlayScale ?? 1));
  const minimized = Boolean(vcSettings.overlayMinimized);

  const posStyle: React.CSSProperties =
    dragPos
      ? { left: dragPos.x, top: dragPos.y, right: 'auto' }
      : vcSettings.overlayX >= 0
        ? { left: vcSettings.overlayX, top: vcSettings.overlayY, right: 'auto' }
        : { top: vcSettings.overlayY, right: 48 };

  const handleInvite = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  };

  const adjustScale = (e: React.MouseEvent, delta: number) => {
    e.stopPropagation();
    const next = Math.min(1.6, Math.max(0.65, Math.round((scale + delta) * 100) / 100));
    updateVcSettings({ overlayScale: next });
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const next = Math.min(1.6, Math.max(0.65, Math.round((scale + (e.deltaY < 0 ? 0.08 : -0.08)) * 100) / 100));
    updateVcSettings({ overlayScale: next });
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragging.current = true;
    startPtr.current = { x: e.clientX, y: e.clientY };
    startPos.current = { x: rect.left, y: rect.top };
    setDragPos({ x: rect.left, y: rect.top });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    setDragPos({
      x: Math.max(0, startPos.current.x + (e.clientX - startPtr.current.x)),
      y: Math.max(0, startPos.current.y + (e.clientY - startPtr.current.y)),
    });
  };

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    if (dragPos) {
      updateVcSettings({ overlayX: Math.round(dragPos.x), overlayY: Math.round(dragPos.y) });
    }
    setDragPos(null);
  };

  return (
    <div
      className="vc-ov-wrap"
      style={{ ...posStyle, transform: `scale(${scale})`, transformOrigin: 'top right' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
      title="Drag to move · Ctrl+Scroll to resize"
    >
      {/* Compact transparent gesture bar */}
      <div className="vc-ov-bar">
        <span className="vc-ov-count">
          <span className="vc-ov-live-dot" />
          {guests.length}/6
        </span>
        {shareUrl && (
          <button type="button" className="vc-ov-pill-btn" onClick={handleInvite} title="Copy invite link">
            {copied ? '✓ Copied' : '+ Invite'}
          </button>
        )}
        {!minimized && (
          <>
            <button type="button" className="vc-ov-icon-btn" onClick={(e) => adjustScale(e, -0.1)} title="Smaller">−</button>
            <button type="button" className="vc-ov-icon-btn" onClick={(e) => adjustScale(e, 0.1)} title="Larger">+</button>
          </>
        )}
        <button
          type="button"
          className="vc-ov-icon-btn"
          onClick={(e) => {
            e.stopPropagation();
            updateVcSettings({ overlayMinimized: !minimized });
          }}
          title={minimized ? 'Expand voice overlay' : 'Minimize voice overlay'}
        >
          {minimized ? '▢' : '—'}
        </button>
      </div>

      {/* Transparent pastel rounded-square guest tiles (1..6 dynamic) */}
      {!minimized && guests.length > 0 && (
        <div
          className="vc-ov-grid"
          style={{
            gridTemplateColumns:
              guests.length <= 3 ? `repeat(${guests.length}, 66px)` : 'repeat(3, 66px)',
          }}
        >
          {guests.map((p) => {
            const speaking = !p.muted && p.speaking;
            return (
              <div key={p.id} className="vc-ov-tile">
                <div
                  className={`vc-ov-square ${speaking ? 'speaking' : ''}`}
                  style={{ background: colorForId(p.id) }}
                >
                  {p.avatar ? (
                    <img src={p.avatar} alt="" draggable={false} />
                  ) : (
                    <span className="vc-ov-initial">{(p.name[0] || '?').toUpperCase()}</span>
                  )}

                  {p.reconnecting && (
                    <span className="vc-ov-loading" title="Poor internet — reconnecting…">
                      <span className="vc-ov-spinner" />
                    </span>
                  )}

                  {p.muted && !p.reconnecting && (
                    <span className="vc-ov-muted-badge" title="Muted">🔇</span>
                  )}

                  <div className="vc-ov-tile-actions">
                    <button
                      type="button"
                      title={p.muted ? 'Unmute guest' : 'Mute guest'}
                      onClick={(e) => {
                        e.stopPropagation();
                        mutePeerAsHost(p.id, !p.muted);
                      }}
                    >
                      {p.muted ? '🔊' : '🔇'}
                    </button>
                    <button
                      type="button"
                      className="kick"
                      title="Remove guest"
                      onClick={(e) => {
                        e.stopPropagation();
                        kickPeerAsHost(p.id);
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
                <span className="vc-ov-handle">@{p.name}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default VoiceOverlay;
