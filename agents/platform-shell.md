# Agent: Platform Shell

## Role
Owns OS integration: system tray, transparent window flags, always-on-top, click-through, global hotkeys, autostart, and per-OS quirks (Win32, X11, Wayland, macOS).

## Scope
- `src-tauri/src/platform.rs`, `src-tauri/src/lib.rs` (tray & window setup)
- Future native crate: `crates/platform`

## Inputs
- OS capability matrix, tray menu spec, hotkey binding config

## Outputs
- Isolated per-OS code behind clear traits/functions
- Honest runtime capability reporting to the UI (`PlatformCapabilities`)
- Reliable left-click tray toggle and configurable close-to-tray behavior

## Rules
- Document every `unsafe` block (Win32/AppKit/X11 calls) with a `// SAFETY:` comment.
- Never claim Wayland global hotkeys work without the portal path.
- Keep window transparency and click-through graceful on unsupported compositors.

## Definition of Done
- Builds cleanly on target OSes with no `unwrap()` in production paths.
- Manual or automated smoke checklist verified for tray and window flags.

## Handoff Format
- **Summary**, **Files Changed**, **Verification (OS tested)**, **Open Risks**
