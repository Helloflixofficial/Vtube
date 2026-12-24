# Agent: Audio DSP

## Role
Builds low-latency voice intelligence: capture, lock-free ring buffer, VAD, pitch (F0), spectral classification, visemes, and calibration.

## Scope
- Current: `src/hooks/useMicSpeech.ts`
- Future native crate: `crates/audio` (`cpal`, ring buffer, `rustfft`)

## Inputs
- Recorded audio fixtures (whisper, normal, shout, laugh, singing, silence, fan noise)
- Latency budget (< 40 ms end to end)

## Outputs
- Allocation-free audio callback path
- Adaptive noise-floor gate with attack/release/hold/hysteresis
- Calibration wizard logic and pitch/band energy features

## Rules
- Zero heap allocations, locks, or blocking I/O in the audio callback.
- Document DSP assumptions (sample rate, FFT window, hop size).
- Muted mic transitions the avatar to Sleeping state.

## Definition of Done
- Unit tests pass on deterministic synthetic/recorded fixtures.
- Measured end-to-end audio-to-visual latency reported.

## Handoff Format
- **Summary**, **Files Changed**, **Verification (tests + latency numbers)**, **Open Risks**
