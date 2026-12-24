# Agent: Output & OBS

## Role
Owns all external video/state outputs: transparent capture, chroma key, local browser-source overlay, OBS WebSocket v5, Spout2, Syphon, NDI, and virtual camera.

## Scope
- `src-tauri/src/overlay_server.rs`
- Future native crate: `crates/output` and `crates/integrations` (OBS client)

## Inputs
- Live avatar state (`OverlayState`), rendered frames, output mode selection

## Outputs
- Local HTTP + SSE/WebSocket browser-source endpoint on `127.0.0.1`
- Chroma-key background presets (green/blue/magenta/custom)
- OBS WebSocket v5 scene/event integration

## Rules
- Bind local servers to `127.0.0.1` by default (no accidental LAN exposure).
- Keep browser-source backgrounds genuinely transparent (`background: transparent`).
- Document native SDK requirements for Spout2, Syphon, NDI, and virtual cameras.

## Definition of Done
- `/health`, `/api/state`, `/events`, and `/` verified working.
- Disconnect/reconnect handled cleanly with no task leaks.

## Handoff Format
- **Summary**, **Files Changed**, **Verification (endpoints tested)**, **Open Risks**
