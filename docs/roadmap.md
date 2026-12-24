# Roadmap (MVP / v1 / v2 / v3)

Status reflects the actual state of this repository today.

## MVP
- [x] Transparent always-on-top borderless window (Tauri v2)
- [x] Mic capture with adaptive noise-floor gate and hold frames (`useMicSpeech.ts`)
- [x] Expression swapping (Normal, Happy, Happy Tears, Disturbed) + speaking bounce
- [x] Custom PNG/JPEG/WebP image upload
- [x] Local MediaPipe Face Landmarker tracking (optional)
- [x] Expanded system tray menu (Show/Hide, Minimize to Tray, Settings, Add Pictures, Always on Top, Click-Through, Audio, Motion, Output/Chroma, Profiles, Start with System, Check for Updates, Exit)
- [x] Click-through toggle command (`set_click_through`)
- [x] Local Browser-Source HTTP + SSE overlay server (`overlay_server.rs`)
- [x] Named profile save/load/list backend (`profiles.rs`)
- [ ] Global hotkeys when unfocused (`global-hotkey` crate + Wayland portal path)
- [ ] 5-second mic calibration wizard UI
- [ ] Native `cpal` + `rustfft` audio thread (future migration for zero-alloc audio path)

## v1
- [ ] Axis-based state machine (Outfit / Expression / Prop)
- [ ] Per-transition animations (crossfade, squash & stretch, easing editor)
- [ ] Modulation matrix & damped spring physics / LFOs
- [ ] Node-graph logic (Trigger -> Condition -> Effect)
- [ ] Unified stream event bus (Twitch EventSub, YouTube Live, Kick)
- [ ] OBS WebSocket v5 client (`obws`)
- [ ] Spout2 (Windows) / Syphon (macOS) zero-copy output

## v2
- [ ] Real-time spectral visemes (6–9 Rhubarb-style mouth shapes)
- [ ] Local ONNX voice emotion detection (`ort`, opt-in)
- [ ] 4–9 point warp grid / mesh deformation
- [ ] WASM sandboxed plugin SDK (`wasmtime`) with user-approved permissions
- [ ] PSD / Krita (`.kra`) / CLIP import + hot-reload

## v3
- [ ] Co-op stage (multiple avatars in one room)
- [ ] Mobile / Stream Deck remote control UI
- [ ] Community asset / plugin marketplace
