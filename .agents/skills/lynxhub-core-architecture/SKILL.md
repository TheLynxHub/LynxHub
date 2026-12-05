---
name: lynxhub-core-architecture
description: Safely modify LynxHub core runtime architecture across tabs, tab-scoped modals, session topbar, terminal/browser integration, child windows (including context menu), Redux state flow, cards, and plugin loading. Use when implementing or fixing behavior in `src/renderer/mainWindow/**`, `src/renderer/childWindows/**`, `src/renderer/shared/ipc/**`, `src/main/childWindows/**`, `src/main/ipc/**`, `src/main/managers/**`, or `src/main/plugins/**` so changes stay compatible across renderer, IPC, and main process.
---

# LynxHub Core Architecture

Use this skill before touching tab/session behavior, modal lifecycle, browser or terminal runtime, Redux synchronization, card behavior, or plugin/module-extension loaders.

## Workflow

1. Pick target area and load only the needed reference file:
- Tabs and modals: `references/tabs-and-modals.md`
- Session topbar + terminal/browser runtime: `references/session-topbar-terminal-browser.md`
- Child windows + context menu runtime: `references/child-windows-and-context-menu.md`
- Redux and event synchronization: `references/redux-state-and-events.md`
- Cards and plugin/module/extension runtime: `references/cards-and-plugins-runtime.md`
2. Trace the full path before editing:
- Renderer UI/component layer (`src/renderer/mainWindow/**`, `src/renderer/childWindows/**`)
- Redux/state/event layer (`src/renderer/mainWindow/redux/**`, `src/renderer/mainWindow/hooks/**`)
- IPC contract layer (`src/common/consts/ipcChannels/**`, `src/renderer/shared/ipc/**`, `src/main/ipc/**`)
- Main runtime layer (`src/main/childWindows/**`, `src/main/managers/**`, `src/main/plugins/**`)
3. Apply minimal cross-layer changes in one pass.
4. Validate locally:
- `npm run typecheck`
- If IPC changed, verify both channel constants and wrappers on renderer/main.
- If tab or modal behavior changed, verify tab close/reopen and tab-switch visibility.
- If terminal/browser behavior changed, verify create/load/stop flows from a running card.
- If child-window behavior changed, verify show/hide/focus behavior, bounds/positioning, and dark-mode updates.

## Core Invariants

- `tabs.activeTab`, `tabs.activePage`, and running-card ownership (`runningCard.tabId`) must stay aligned.
- Closing a tab must also clean dependent state and resources:
`tabs` + tab-scoped `modals` + `cards.runningCard` + browser view + volume state.
- Tab-scoped modals are keyed by `tabID`, not global singletons.
- Session topbar always renders shared controls plus view-specific controls.
- Browser and terminal runtime are IPC-backed; do not change only one side.
- Child windows are independent renderer apps; keep each window's IPC contract and lifecycle isolated from main-window Redux.
- Plugin/module/extension API contracts are defined in `src/common/types/plugins/**`; runtime loaders on main and renderer must remain compatible.

## Do Not Skip

- If you add or rename IPC channels, update all 3 layers:
1. `src/common/consts/ipcChannels/**`
2. `src/main/ipc/**`
3. `src/renderer/shared/ipc/**`
- If you add a tab-scoped modal, add open/close/remove actions and registry wiring (`tabModalRegistry` + `useTabModalLifecycle`).
- If you alter browser/terminal launch or teardown, verify `cards` reducer side-effects and tab removal cleanup.
- If you alter child windows, keep build inputs and lifecycle in sync:
1. `electron.vite.config.ts` renderer `input`
2. `src/renderer/<window>.html` + `src/renderer/childWindows/<window>/index.tsx`
3. `src/main/childWindows/**` manager creation/cleanup paths
4. `src/main/ipc/application.ts` dark-mode fan-out if the window should react to theme
- If you alter plugin APIs or card methods, update shared types first, then renderer and main loaders.

## References

- Tabs and tab-scoped modal architecture: `references/tabs-and-modals.md`
- Session topbar and terminal/browser runtime: `references/session-topbar-terminal-browser.md`
- Child windows and context menu runtime: `references/child-windows-and-context-menu.md`
- Redux architecture and IPC event sync: `references/redux-state-and-events.md`
- Cards and plugin runtime (modules/extensions): `references/cards-and-plugins-runtime.md`
