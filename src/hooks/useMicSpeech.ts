// ============================================================
// hooks/useMicSpeech.ts
// Clean, reliable direct microphone volume detection
// 1:1 match between Live Mic Level bar and mouth animation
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

export function useMicSpeech({
  enabled,
  deviceId = '',
  sensitivity,
  speakingHoldMs = 240,
}: Options) {
  const setSpeaking = useAppStore((s) => s.setSpeaking);
  const setMicLevel = useAppStore((s) => s.setMicLevel);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    let aborted = false;

    async function initAudio() {
      if (!enabled) return;

      try {
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        } catch {
          // If selected mic was unplugged/unavailable, fall back to system default
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
        }

        if (aborted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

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

        const tick = (nowMs: number) => {
          if (aborted) return;

          if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }

          analyser.getByteTimeDomainData(timeData);

          // Straightforward time-domain RMS volume (0-100)
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const sample = (timeData[i] - 128) / 128; // -1..1
            sumSq += sample * sample;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          // Scale RMS so normal talking lands cleanly around 20-70%
          const rawPct = Math.min(100, rms * 280);

          smoothLevel = smoothLevel * 0.55 + rawPct * 0.45;
          const level = Math.round(smoothLevel);

          if (level !== lastSentLevel) {
            lastSentLevel = level;
            setMicLevel(level);
          }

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

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        console.warn('[VTuber] Microphone access failed:', err);
      }
    }

    initAudio();

    return () => {
      aborted = true;
      cancelAnimationFrame(rafRef.current);
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setSpeaking(false);
      setMicLevel(0);
    };
  }, [enabled, deviceId, sensitivity, speakingHoldMs, setSpeaking, setMicLevel]);
}
