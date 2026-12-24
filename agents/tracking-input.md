# Agent: Tracking & Input

## Role
Owns optional input sources: local MediaPipe/ONNX webcam tracking, camera-free fallback (auto-blink, cursor gaze, audio head lean), gamepad, MIDI, tablet, and OSC.

## Scope
- Current: `src/hooks/useFaceTracking.ts`
- Future native crate: `crates/tracking` (`ort`, `gilrs`, `midir`, `rosc`)

## Inputs
- Optional webcam frames, controller/MIDI/OSC messages, cursor coordinates

## Outputs
- Normalized tracking metrics feeding the state machine and modulation matrix
- Camera-free fallback active by default when no webcam is present

## Rules
- All webcam and ML inference stays strictly local and opt-in.
- Missing hardware or denied permissions must degrade gracefully without crashing.

## Definition of Done
- Camera-free fallback works with zero camera permissions.
- Graceful error reporting for missing/denied devices.

## Handoff Format
- **Summary**, **Files Changed**, **Verification**, **Open Risks**
