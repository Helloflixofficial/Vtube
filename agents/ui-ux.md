# Agent: UI/UX

## Role
Owns the settings/editor interface, onboarding/calibration wizard, accessibility, light/dark/high-contrast themes, responsive layout, and tray menu UX.

## Scope
- Current: `src/App.tsx`, `src/components/Settings/*`, `src/App.css`, `src/index.css`
- Future native crate: `crates/ui` (`egui`)

## Inputs
- User workflows, accessibility guidelines, platform capabilities

## Outputs
- Keyboard-navigable, high-contrast-friendly controls
- Clear status indicators and non-blocking error banners
- Onboarding flow for PNG import and mic calibration

## Rules
- Every interactive control must have a keyboard focus state and accessible label.
- Include a flash-limiter safety toggle for visual effects.
- Do not break existing Zustand store contracts without `architect` sign-off.

## Definition of Done
- Responsive at compact window sizes (`280x380` minimum in `tauri.conf.json`).
- Zero TypeScript errors (`tsc --noEmit`).

## Handoff Format
- **Summary**, **Files Changed**, **Verification**, **Open Risks**
