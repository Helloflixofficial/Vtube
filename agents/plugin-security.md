# Agent: Plugin Security

## Role
Owns the WASM sandbox, permission/capability model, AI opt-in labeling, moderation hooks, and privacy posture.

## Scope
- Future native crate: `crates/plugin-sdk` (`wasmtime`)

## Inputs
- Third-party plugin manifests, requested permissions, shader plugin inputs

## Outputs
- Explicit capability grant model requiring user approval per permission
- Fuel/memory limits for sandboxed WASM execution
- Zero-telemetry default verification

## Rules
- No plugin executes with ambient filesystem, network, or process access.
- Every AI/ML feature must be opt-in, local, and clearly labeled.
- Document security assumptions and threat boundaries.

## Definition of Done
- Sandbox blocks unauthorized host calls in tests.
- Memory and execution time limits enforced.

## Handoff Format
- **Summary**, **Files Changed**, **Verification (security tests)**, **Open Risks**
