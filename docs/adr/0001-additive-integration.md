# ADR 0001: Additive Integration Without Breaking Existing API

## Status
Accepted

## Context
The repository already implements a working Tauri v2 + React 19 + TypeScript + Zustand PNG VTuber desktop app with an active build and existing IPC commands (`get_settings`, `save_settings`, `set_always_on_top`, `minimize_window`, `hide_window`, `exit_app`, `open_camera_settings`). The user requested adding missing capabilities from the PNGForge specification without making large breaking changes to the existing API.

## Decision
- Keep all existing Tauri commands, `Settings` fields, Zustand store APIs, and React components unchanged.
- Add missing Rust backend capabilities in focused new modules (`overlay_server.rs`, `platform.rs`, `profiles.rs`) using only already-cached dependencies (`tokio`, `serde`, `serde_json`, `log`).
- Expand the system tray menu in `lib.rs` with the missing actions while preserving existing tray event names (`tray-open-settings`, `tray-toggle-always-top`).
- Document the architecture, roadmap (MVP/v1/v2/v3), and honest platform limitations under `docs/`.
- Add the `/agents` multi-agent prompt directory for future milestone execution.

## Consequences
- Existing frontend code and integrations keep working without modification.
- `cargo check` and `cargo test` stay fast with zero new dependency downloads.
- Heavy native features (`wgpu`, `cpal`, `rustfft`, `ort`, `wasmtime`, `obws`, Spout2/Syphon) remain clearly scoped for future milestones.
