# Agent: Stream Events

## Role
Owns the unified pub/sub event bus, platform adapters (Twitch EventSub, YouTube Live, Kick, TikTok), chat-driven mood, emote throwing, and local control APIs.

## Scope
- Future native crate: `crates/integrations`
- Current local API foundation: `src-tauri/src/overlay_server.rs` (`/api/state`, `/events`)

## Inputs
- Platform webhook/WebSocket events, local REST/WebSocket commands

## Outputs
- Typed `StreamEvent` enum behind an adapter trait
- Rate-limited chat-driven mood & sticker physics triggers
- Local Stream Deck / phone remote control API

## Rules
- Never log OAuth tokens, API keys, or viewer secrets.
- Apply bounded channels and backpressure to prevent memory spikes during raids.
- Keep all integrations opt-in and offline-safe.

## Definition of Done
- Adapter trait compiles with at least one mock/fixture test suite.
- Backpressure and reconnect backoff verified.

## Handoff Format
- **Summary**, **Files Changed**, **Verification**, **Open Risks**
