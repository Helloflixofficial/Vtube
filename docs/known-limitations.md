# Known Limitations

1. **Architecture**: The current project uses Tauri v2 + React 19 (not a standalone `wgpu` + `egui` Cargo workspace). This keeps the existing API intact and avoids breaking existing UI/IPC contracts.
2. **Global Hotkeys**: Keyboard shortcuts currently fire only while the window is focused. Unfocused global hotkeys require adding the `global-hotkey` crate (and on Wayland, `xdg-desktop-portal` GlobalShortcuts).
3. **Wayland Transparency & Click-Through**: Behavior depends on the compositor (Mutter, KWin, Sway, Hyprland). Some compositors limit per-pixel alpha or input-shape click-through.
4. **Spout2 / Syphon / NDI / Virtual Camera**: Not yet bundled; these require native SDKs/drivers (`windows` DXGI shared textures for Spout2, Syphon framework on macOS, NDI SDK, and OS-signed virtual camera drivers).
5. **macOS Camera & Accessibility Permissions**: macOS requires user-granted Camera and Accessibility permissions; virtual camera extensions require code signing and notarization.
6. **Audio Capture Path**: Microphone analysis currently uses the Web Audio API in the webview (`useMicSpeech.ts`). Native `cpal` + lock-free ring buffer + `rustfft` is planned for lower jitter and stricter latency guarantees.
7. **Browser Source Server**: Uses Server-Sent Events (`GET /events`) and REST (`GET/POST /api/state`) over `127.0.0.1` instead of full WebSocket upgrades to avoid adding heavy dependencies while staying compatible with OBS Browser Source.
