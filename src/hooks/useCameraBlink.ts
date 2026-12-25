// ============================================================
// hooks/useCameraBlink.ts
// Ultra-lightweight optional camera blink tracking for low-end PCs:
//   - Lazy-loads @mediapipe/tasks-vision ONLY when camera is ON
//     (0 MB RAM / 0% CPU when disabled)
//   - Tiny 320x240 capture + throttled ~12 fps inference
//   - Uses CPU delegate (safe on integrated graphics / old laptops)
//   - Cleanly releases webcam & landmarker memory when turned OFF
// ============================================================

import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

interface Options {
  enabled: boolean;
  onBlinkChange: (blinking: boolean) => void;
  blinkThreshold?: number; // 0-1 (default ~0.42)
}

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// ~20 fps at tiny 320x240 catches fast natural blinks (120-200ms) with very low CPU
const DETECT_INTERVAL_MS = 50;
// Minimum visible closed-eye duration so every blink renders crisply
const MIN_BLINK_HOLD_MS = 110;

export function useCameraBlink({
  enabled,
  onBlinkChange,
  blinkThreshold = 0.28,
}: Options) {
  const setTrackingStatus = useAppStore((s) => s.setTrackingStatus);
  const setTrackingError = useAppStore((s) => s.setTrackingError);
  const setFaceDetected = useAppStore((s) => s.setFaceDetected);
  const onBlinkRef = useRef(onBlinkChange);
  onBlinkRef.current = onBlinkChange;

  useEffect(() => {
    if (!enabled) {
      setTrackingStatus('idle');
      setTrackingError(null);
      setFaceDetected(false);
      onBlinkRef.current(false);
      return;
    }

    let aborted = false;
    let stream: MediaStream | null = null;
    let video: HTMLVideoElement | null = null;
    let timerId: number | undefined;
    let landmarker: {
      detectForVideo: (video: HTMLVideoElement, timestampMs: number) => {
        faceBlendshapes?: { categories: { categoryName: string; score: number }[] }[];
      };
      close: () => void;
    } | null = null;

    let isBlinking = false;
    let blinkStartMs = 0;
    let lastFaceDetected = false;
    const closeThreshold = Math.max(0.12, blinkThreshold * 0.65);

    async function start() {
      try {
        setTrackingError(null);
        setTrackingStatus('requesting_camera');

        // Tiny resolution keeps RAM & CPU ultra-low
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 320, max: 320 },
            height: { ideal: 240, max: 240 },
            frameRate: { ideal: 15, max: 15 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (aborted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        video = document.createElement('video');
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        video.width = 320;
        video.height = 240;
        await video.play();

        if (aborted) return;

        setTrackingStatus('loading_model');

        // Dynamic import keeps initial bundle & RAM tiny when camera is OFF
        const vision = await import('@mediapipe/tasks-vision');
        if (aborted) return;

        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        if (aborted) return;

        const created = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
          runningMode: 'VIDEO',
          numFaces: 1,
        });

        if (aborted) {
          created.close();
          return;
        }

        landmarker = created;
        setTrackingStatus('detecting');

        let lastVideoTime = -1;

        timerId = window.setInterval(() => {
          if (aborted || !video || !landmarker || video.readyState < 2) return;
          if (video.currentTime === lastVideoTime) return;
          lastVideoTime = video.currentTime;

          try {
            const result = landmarker.detectForVideo(video, performance.now());
            const cats = result.faceBlendshapes?.[0]?.categories;
            const hasFace = Boolean(cats && cats.length > 0);

            if (hasFace !== lastFaceDetected) {
              lastFaceDetected = hasFace;
              setFaceDetected(hasFace);
            }

            if (!hasFace || !cats) {
              if (isBlinking) {
                isBlinking = false;
                onBlinkRef.current(false);
              }
              return;
            }

            let left = 0;
            let right = 0;
            for (let i = 0; i < cats.length; i++) {
              const name = cats[i].categoryName;
              if (name === 'eyeBlinkLeft') left = cats[i].score;
              else if (name === 'eyeBlinkRight') right = cats[i].score;
            }

            const avgBlink = (left + right) * 0.5;
            const maxBlink = Math.max(left, right);
            const nowMs = performance.now();

            if (!isBlinking) {
              if (avgBlink >= blinkThreshold || maxBlink >= blinkThreshold + 0.16) {
                isBlinking = true;
                blinkStartMs = nowMs;
                onBlinkRef.current(true);
              }
            } else {
              const eyesOpen = avgBlink < closeThreshold && maxBlink < closeThreshold + 0.16;
              if (eyesOpen && nowMs - blinkStartMs >= MIN_BLINK_HOLD_MS) {
                isBlinking = false;
                onBlinkRef.current(false);
              }
            }
          } catch (err) {
            console.warn('[VTuber] Blink frame error:', err);
          }
        }, DETECT_INTERVAL_MS);
      } catch (err) {
        if (aborted) return;
        const msg = err instanceof Error ? err.message : 'Camera access failed';
        console.warn('[VTuber] Camera blink tracking failed:', msg);
        setTrackingStatus('error');
        setTrackingError(msg);
      }
    }

    start();

    return () => {
      aborted = true;
      if (timerId !== undefined) window.clearInterval(timerId);
      if (landmarker) {
        try {
          landmarker.close();
        } catch {}
        landmarker = null;
      }
      if (video) {
        video.pause();
        video.srcObject = null;
        video = null;
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      setFaceDetected(false);
      onBlinkRef.current(false);
    };
  }, [enabled, blinkThreshold, setTrackingStatus, setTrackingError, setFaceDetected]);
}
