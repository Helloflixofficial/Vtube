// ============================================================
// hooks/useMicSpeech.ts
// Real-time microphone speech detection with:
//   - Highpass + lowpass voice-band filtering (cuts car/bike rumble & hiss)
//   - DynamicsCompressorNode (clamps sudden claps/bangs/utensil clatter)
//   - Speech-band vs non-speech energy ratio check (voice-only gate)
//   - Attack delay + hysteresis + configurable hold (prevents flicker)
// ============================================================

import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

interface Options {
  enabled: boolean;
  sensitivity: number; // 0-100 open threshold
  noiseCompressorEnabled?: boolean;
  noiseRejectionStrength?: number; // 0-100 (higher = stricter voice-only rejection)
  speakingHoldMs?: number; // ms to keep speaking image active after voice stops
}

export function useMicSpeech({
  enabled,
  sensitivity,
  noiseCompressorEnabled = true,
  noiseRejectionStrength = 60,
  speakingHoldMs = 400,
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
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
        });
        if (aborted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const AudioContextClass =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioContextClass();
        audioContextRef.current = audioCtx;

        const source = audioCtx.createMediaStreamSource(stream);

        // Raw analyser used to measure out-of-band noise (engine rumble & clap/hiss spikes)
        const rawAnalyser = audioCtx.createAnalyser();
        rawAnalyser.fftSize = 512;
        rawAnalyser.smoothingTimeConstant = 0.25;
        source.connect(rawAnalyser);

        // Voice-only analysis chain: highpass -> lowpass -> compressor -> voiceAnalyser
        const voiceAnalyser = audioCtx.createAnalyser();
        voiceAnalyser.fftSize = 512;
        voiceAnalyser.smoothingTimeConstant = 0.45;

        if (noiseCompressorEnabled) {
          // Cut low-frequency rumble (cars, bikes, AC hum, fans, desk bumps)
          const highpass = audioCtx.createBiquadFilter();
          highpass.type = 'highpass';
          highpass.frequency.value = 180 + (noiseRejectionStrength / 100) * 90; // 180-270 Hz
          highpass.Q.value = 0.707;

          // Cut high-frequency hiss, claps, spoon/dish clatter, keyboard clicks
          const lowpass = audioCtx.createBiquadFilter();
          lowpass.type = 'lowpass';
          lowpass.frequency.value = 3600 - (noiseRejectionStrength / 100) * 600; // 3600-3000 Hz
          lowpass.Q.value = 0.707;

          // Compress sudden loud transients (claps, bangs, coughs) so they don't spike
          const compressor = audioCtx.createDynamicsCompressor();
          compressor.threshold.value = -28;
          compressor.knee.value = 12;
          compressor.ratio.value = 4 + (noiseRejectionStrength / 100) * 8; // 4:1 to 12:1
          compressor.attack.value = 0.003;
          compressor.release.value = 0.22;

          source.connect(highpass);
          highpass.connect(lowpass);
          lowpass.connect(compressor);
          compressor.connect(voiceAnalyser);
        } else {
          source.connect(voiceAnalyser);
        }

        const voiceBins = new Uint8Array(voiceAnalyser.frequencyBinCount);
        const rawBins = new Uint8Array(rawAnalyser.frequencyBinCount);
        const binHz = audioCtx.sampleRate / voiceAnalyser.fftSize;

        const hzToBin = (hz: number) =>
          Math.max(0, Math.min(voiceBins.length - 1, Math.round(hz / binHz)));

        const lowNoiseEnd = hzToBin(190);
        const speechStart = hzToBin(300);
        const speechEnd = Math.max(speechStart + 1, hzToBin(3000));
        const highNoiseStart = hzToBin(3800);

        let smoothVolume = 0;
        let noiseFloor = 0;
        let isFirstFrame = true;
        let isSpeaking = false;
        let attackStartMs: number | null = null;
        let lastVoiceMs = 0;
        let lastSentMicLevel = -1;
        let lastSentSpeaking: boolean | null = null;

        // Attack duration rejects short claps/coughs/spoons (scales 40ms -> 150ms)
        const attackMs = noiseCompressorEnabled
          ? 40 + (noiseRejectionStrength / 100) * 110
          : 20;
        // Speech must dominate non-speech energy when compressor is on
        const minSpeechRatio = noiseCompressorEnabled
          ? 0.9 + (noiseRejectionStrength / 100) * 0.9 // 0.9 to 1.8
          : 0;
        // Hysteresis: close threshold is lower than open threshold to prevent flicker
        const openThreshold = sensitivity;
        const closeThreshold = Math.max(1, sensitivity * 0.65);

        const avgRange = (arr: Uint8Array, start: number, end: number) => {
          if (end <= start) return 0;
          let sum = 0;
          for (let i = start; i < end; i++) sum += arr[i];
          return sum / (end - start);
        };

        const checkVolume = (nowMs: number) => {
          if (aborted) return;

          voiceAnalyser.getByteFrequencyData(voiceBins);
          rawAnalyser.getByteFrequencyData(rawBins);

          const speechAvg = avgRange(voiceBins, speechStart, speechEnd);
          const voicePct = (speechAvg / 255) * 100;

          // Smooth volume to suppress short impulsive clicks
          smoothVolume = smoothVolume * 0.72 + voicePct * 0.28;

          // Adaptive room noise floor
          if (isFirstFrame) {
            noiseFloor = smoothVolume;
            isFirstFrame = false;
          } else if (smoothVolume < noiseFloor) {
            noiseFloor = noiseFloor * 0.9 + smoothVolume * 0.1;
          } else if (!isSpeaking) {
            // Slowly adapt upward only while idle so speech doesn't raise the floor
            noiseFloor = Math.min(35, noiseFloor + 0.008);
          }

          const adjustedVolume = Math.max(0, smoothVolume - noiseFloor);

          // Check speech-band dominance against raw low rumble (cars/bikes) & high clatter (claps/utensils)
          let isVoiceLike = true;
          if (noiseCompressorEnabled) {
            const rawLow = avgRange(rawBins, 1, Math.max(2, lowNoiseEnd));
            const rawHigh = avgRange(rawBins, highNoiseStart, rawBins.length);
            const rawSpeech = avgRange(rawBins, speechStart, speechEnd);
            const nonSpeech = Math.max(1, Math.max(rawLow * 1.1, rawHigh * 1.25));
            const speechRatio = rawSpeech / nonSpeech;
            isVoiceLike = speechRatio >= minSpeechRatio;
          }

          const nextMicLevel = Math.round(isVoiceLike ? adjustedVolume : 0);
          if (nextMicLevel !== lastSentMicLevel) {
            lastSentMicLevel = nextMicLevel;
            setMicLevel(nextMicLevel);
          }

          const activeThreshold = isSpeaking ? closeThreshold : openThreshold;
          const aboveThreshold = isVoiceLike && adjustedVolume > activeThreshold;

          if (isSpeaking) {
            if (aboveThreshold) {
              lastVoiceMs = nowMs;
            } else if (nowMs - lastVoiceMs >= speakingHoldMs) {
              isSpeaking = false;
              attackStartMs = null;
            }
          } else if (aboveThreshold) {
            if (attackStartMs === null) {
              attackStartMs = nowMs;
            } else if (nowMs - attackStartMs >= attackMs) {
              isSpeaking = true;
              lastVoiceMs = nowMs;
            }
          } else {
            attackStartMs = null;
          }

          if (isSpeaking !== lastSentSpeaking) {
            lastSentSpeaking = isSpeaking;
            setSpeaking(isSpeaking);
          }
          rafRef.current = requestAnimationFrame(checkVolume);
        };

        rafRef.current = requestAnimationFrame(checkVolume);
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
  }, [
    enabled,
    sensitivity,
    noiseCompressorEnabled,
    noiseRejectionStrength,
    speakingHoldMs,
    setSpeaking,
    setMicLevel,
  ]);
}
