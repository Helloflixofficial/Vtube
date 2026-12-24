# Agent Orchestration Guide

This directory contains one role specification per specialized engineering agent for evolving this repository toward the full PNGForge feature set.

## Orchestration Rules

1. **Milestone-by-milestone execution**: Complete MVP items before v1, v1 before v2, and v2 before v3.
2. **Single ownership**: One agent owns each crate or module at a time.
3. **API stability**: `architect` must approve any cross-crate or breaking IPC/API change via an ADR in `docs/adr/`.
4. **Handoff contract**: Every handoff includes a concise summary, exact file diffs, verification command output, and known risks.
5. **Quality gate**: `qa-perf` blocks a milestone if tests fail, clippy reports errors, or performance budgets regress.
6. **Honest status**: Nothing is reported "done" without compiling code, passing tests, and measured numbers when budgets apply.

## Agents

| File | Responsibility |
|------|----------------|
| `architect.md` | Workspace layout, traits, public APIs, ADRs, dependency & licence review |
| `audio-dsp.md` | Capture, VAD, pitch (F0), spectral classification, calibration, latency |
| `renderer.md` | Rendering pipeline, atlas, blending, warp grid, shaders, frame pacing |
| `platform-shell.md` | Tray, window transparency, click-through, global hotkeys, autostart |
| `output-obs.md` | Spout2, Syphon, NDI, virtual camera, browser source, OBS WebSocket |
| `motion-physics.md` | Spring solver, LFOs, modulation matrix, transitions, node graph |
| `tracking-input.md` | Webcam/ONNX tracking, gamepad, MIDI, OSC, camera-free fallback |
| `stream-events.md` | Event bus, Twitch/YouTube/Kick adapters, chat mood, local API |
| `ui-ux.md` | Settings/editor UX, onboarding wizard, accessibility, themes, tray UX |
| `plugin-security.md` | WASM sandbox, permission model, moderation, privacy |
| `qa-perf.md` | Unit/integration/golden tests, benchmarks, profiling, CI gates |
| `release-docs.md` | Installers, signing notes, auto-update, docs, changelog |
