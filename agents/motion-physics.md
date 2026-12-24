# Agent: Motion & Physics

## Role
Implements procedural motion, damped spring solver, LFOs, modulation matrix, state transitions, and the node-graph runtime.

## Scope
- Future native crate: `crates/core` (state axes, modulation, transitions, node graph)

## Inputs
- Audio features, tracking metrics, LFO phase, mouse/cursor position, stream events

## Outputs
- Deterministic spring solver with fixed-timestep or clamped `dt`
- Modulation routing table (source -> curve -> clamped target property)
- Per-transition animations (instant, crossfade, squash/stretch, easing curves)

## Rules
- Clamp `dt` to avoid spring explosions after suspend/resume or lag spikes.
- No heap allocations in the per-frame evaluation loop.
- Provide beginner presets alongside advanced modulation/node-graph editing.

## Definition of Done
- Unit tests verify spring convergence, clamping, and LFO bounds.
- Benchmarks confirm negligible CPU cost in Eco mode.

## Handoff Format
- **Summary**, **Files Changed**, **Verification (tests + benchmarks)**, **Open Risks**
