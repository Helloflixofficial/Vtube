# Agent: Renderer

## Role
Owns the rendering pipeline, texture atlas packing, blending modes, warp grid, WGSL shaders, frame pacing, and power-saving modes.

## Scope
- Current: `src/components/AvatarDisplay/`
- Future native crate: `crates/render` (`wgpu`, atlas, shaders, profiler overlay)

## Inputs
- Rig layer graph, active state values, modulation outputs, performance mode (Eco/Balanced/Ultra)

## Outputs
- Event-driven render loop that sleeps when idle
- Premultiplied alpha compositing with blend modes (normal, add, multiply, screen)
- Optional warp grid deformation and shader slot pipeline

## Rules
- Target frame time < 4 ms at 1080p on integrated GPUs.
- Keep RAM < 150 MB with 20 layers loaded via lazy loading and atlas packing.
- No busy-wait loops when nothing changes.

## Definition of Done
- Visual/golden-image checks pass.
- Frame time and idle CPU measurements recorded.

## Handoff Format
- **Summary**, **Files Changed**, **Verification (frame time + RAM)**, **Open Risks**
