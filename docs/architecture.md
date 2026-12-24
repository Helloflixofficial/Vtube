# Architecture Summary

This repository preserves the existing **Tauri v2 + React 19 + TypeScript + Zustand** desktop application (`PNG VTuber`) and adds missing backend capabilities additively without breaking existing IPC commands or frontend store APIs.

## Data Flow

```text
Mic / Webcam / Tray / Local REST
   |
   +--> Frontend Hooks (useMicSpeech, useFaceTracking)
   |       |
   |       v
   |    Zustand Store (expression, speaking, micLevel, settings)
   |       |
   |       +--> AvatarDisplay (bounce / squash / drag / custom PNGs)
   |       +--> Tauri IPC (commands.rs)
   |               |
   |               +--> AppState (settings)
   |               +--> Profiles (JSON save/load/list)
   |               +--> Platform (capabilities, click-through, OS settings)
   |               +--> OverlayServer (127.0.0.1:4789 HTTP + SSE Browser Source)
   |
   +--> Outputs
           - Transparent always-on-top window (Tauri / WebView2 / WKWebView / WebKitGTK)
           - Chroma-key backgrounds (transparent, #00ff00, #0000ff, #ff00ff)
           - OBS Browser Source (GET / + GET /events SSE)
           - Local REST state API (GET/POST /api/state)
```

## Existing API (Preserved Unchanged)

- `get_settings`, `save_settings`
- `set_always_on_top`, `minimize_window`, `hide_window`, `exit_app`
- `open_camera_settings`
- `tray-open-settings`, `tray-toggle-always-top` events

## Additive Rust Modules (`src-tauri/src/`)

- `overlay_server.rs`: Zero-extra-dependency local HTTP + Server-Sent Events server built on `tokio` for OBS Browser Source and local REST state sync.
- `platform.rs`: OS capability reporting (`PlatformCapabilities`), click-through toggle support, and isolated OS camera privacy launcher.
- `profiles.rs`: Named profile persistence under the OS user config directory (`%APPDATA%/png-vtuber/profiles`, `~/Library/Application Support/png-vtuber/profiles`, or `$XDG_CONFIG_HOME/png-vtuber/profiles`).

## Additive Tauri Commands

- `set_click_through(value: bool)`
- `get_platform_capabilities()`
- `start_overlay_server(port: u16)`
- `stop_overlay_server()`
- `get_overlay_server_status()`
- `publish_overlay_state(next: OverlayState)`
- `save_profile(name: String, settings: Settings)`
- `load_profile(name: String)`
- `list_profiles()`
