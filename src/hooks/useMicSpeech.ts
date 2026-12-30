// ============================================================
// hooks/useMicSpeech.ts
// Clean, reliable direct microphone volume detection
// Handles no mic, permission denied, and mid-session unplugging.
// ============================================================

import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

interface Options {
  enabled: boolean;
  deviceId?: string;
  sensitivity: number; // 0-100 threshold (1:1 with slider & bar marker)
  noiseCompressorEnabled?: boolean;
  noiseRejectionStrength?: number;
  speakingHoldMs?: number; // ms to keep speaking mouth open after voice stops
}

function formatMicError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission denied — allow desktop apps in Windows Privacy Settings.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone found — plug in a mic or headset and retry.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Microphone is busy in another app or disconnected.';
  }
  return err instanceof Error && err.message
    ? `Microphone error: ${err.message}`
    : 'Unable to access microphone.';
}

export function useMicSpeech({
  enabled,
  deviceId = '',
  sensitivity,
  speakingHoldMs = 240,
}: Options) {
  const setSpeaking = useAppStore((s) => s.setSpeaking);
  const setMicLevel = useAppStore((s) => s.setMicLevel);
  const setMicError = useAppStore((s) => s.setMicError);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      setMicError(null);
      setSpeaking(false);
      setMicLevel(0);
      return;
    }

    let aborted = false;
    let initTimer: number | undefined;

    async function initAudio() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('Microphone API is unavailable in this environment.');
        return;
      }

      try {
        setMicError(null);

        // Give Windows WASAPI / Bluetooth Hands-Free a moment to release the previous stream
        if (deviceId) {
          await new Promise((r) => {
            initTimer = window.setTimeout(r, 140);
          });
          if (aborted) return;
        }

        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        } catch (primaryErr) {
          if (deviceId) {
            // Try selected Bluetooth/USB mic without strict DSP constraints first
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: { deviceId: { exact: deviceId } },
              });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
              });
            }
          } else {
            throw primaryErr;
          }
        }

        if (aborted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        // Detect mid-session mic unplugging immediately
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.onended = () => {
            if (aborted) return;
            window.clearInterval(rafRef.current);
            setSpeaking(false);
            setMicLevel(0);
            setMicError('Microphone unplugged — reconnect it and click Refresh or toggle Mic.');
          };
        }

        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioContextClass();
        audioContextRef.current = audioCtx;
        if (audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }

        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.35;
        source.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);

        let smoothLevel = 0;
        let isSpeaking = false;
        let lastLoudMs = 0;
        let lastSentLevel = -1;
        let lastSentSpeaking: boolean | null = null;

        const openThreshold = Math.max(1, sensitivity);
        const closeThreshold = Math.max(0.5, openThreshold * 0.7);

        const tick = () => {
          if (aborted) return;

          if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }

          analyser.getByteTimeDomainData(timeData);

          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const sample = (timeData[i] - 128) / 128;
            sumSq += sample * sample;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const rawPct = Math.min(100, rms * 280);

          smoothLevel = smoothLevel * 0.55 + rawPct * 0.45;
          const level = Math.round(smoothLevel);

          if (Math.abs(level - lastSentLevel) >= 2 || (level === 0 && lastSentLevel !== 0)) {
            lastSentLevel = level;
            setMicLevel(level);
          }

          const nowMs = performance.now();
          if (isSpeaking) {
            if (smoothLevel >= closeThreshold) {
              lastLoudMs = nowMs;
            } else if (nowMs - lastLoudMs >= speakingHoldMs) {
              isSpeaking = false;
            }
          } else if (smoothLevel >= openThreshold) {
            isSpeaking = true;
            lastLoudMs = nowMs;
          }

          if (isSpeaking !== lastSentSpeaking) {
            lastSentSpeaking = isSpeaking;
            setSpeaking(isSpeaking);
          }
        };

        // 75 ms (~13 fps) keeps lip-sync snappy at lower CPU cost, even when covered.
        tick();
        rafRef.current = window.setInterval(tick, 75);
      } catch (err) {
        if (aborted) return;
        const message = formatMicError(err);
        console.warn('[VTuber]', message, err);
        setMicError(message);
        setSpeaking(false);
        setMicLevel(0);
      }
    }

    initAudio();

    return () => {
      aborted = true;
      if (initTimer !== undefined) window.clearTimeout(initTimer);
      window.clearInterval(rafRef.current);
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        streamRef.current = null;
      }
      setSpeaking(false);
      setMicLevel(0);
    };
  }, [enabled, deviceId, sensitivity, speakingHoldMs, setSpeaking, setMicLevel, setMicError]);
}
