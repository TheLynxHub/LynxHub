---
name: lynxhub-core-architecture
description: Safely modify LynxHub core runtime architecture across tabs, TabModal/TabAlertDialog, session restore, unified ChildWindowManager & standalone child windows (QuickWeb, loading, toast), Redux state & event hooks, and cards runtime. Use when changing `src/renderer/mainWindow/layouts/**`, `redux/**`, `hooks/**`, `components/card/**`, `components/TabModal.tsx`, `src/renderer/childWindows/**`, or `src/main/childWindows/**`.
---

# LynxHub Core Architecture

Read only the reference file matching your task before editing:

| Area | Reference |
| --- | --- |
| Tabs, `TabWrapper`/`TabContext`, `AppPages`, `TabModal`/`TabAlertDialog`, session restore | [references/tabs-and-modals.md](references/tabs-and-modals.md) |
| Unified `ChildWindowManager` (`contextMenu.html`), `QuickWeb`, `LoadingWindow`, `ToastWindow` | [references/child-windows-and-context-menu.md](references/child-windows-and-context-menu.md) |
| Redux slices, `buildPreloadedState`, side-effecting reducers, `AppHooks` | [references/redux-state-and-events.md](references/redux-state-and-events.md) |
| Cards (`useCardStore`, `useCardActions`, `ModuleActionsMenu`, `toolsCardRegistry`) & loaders | [references/cards-and-plugins-runtime.md](references/cards-and-plugins-runtime.md) |

*(For terminal/PTY, embedded browser, bookmarks, and QuickWeb view internals, load the `terminal-and-browser` skill.)*

## Core Invariants

- **Canonical Tab Teardown**: Always close tabs through `useRemoveTab` (`src/renderer/mainWindow/layouts/tabs/utils.tsx`) — never call `tabsActions.removeTab` directly, or PTYs, browser views, volume state, progress bars, and `recentlyClosedTabs` will leak.
- **Tab-Scoped Modals**: Use `<TabModal>` (`components/TabModal.tsx`) or `<TabAlertDialog>` (`components/TabAlertDialog.tsx`), which automatically portal into `#${tabId}_wrapper` via `UNSAFE_PortalProvider` and keep per-tab modals isolated across tab switches. Card overlay open states belong in `useCardStore` (`overlayStates`), NOT in Redux `modals`.
- **Child Windows**: `contextMenu`, `bookmarkTooltip`, `linkPreview`, and non-Linux `shareScreen` all share a single preloaded `WebContentsView` (`ChildWindowManager` + `contextMenu.html`). `LoadingWindow`, `ToastWindow`, and `QuickWindowManager` are standalone `BrowserWindow`s.
- **Theme & Locale Fan-Out**: New standalone windows must be registered in `notifyAllWindowsDarkMode` (`src/main/ipc/application.ts`), `LocalizationManager.broadcastLanguageChange` (`src/main/managers/localization.ts`), and `electron.vite.config.ts` (`renderer.build.rollupOptions.input`).
- **Preloaded State**: Persisted Redux defaults come from `buildPreloadedState()` (`src/renderer/mainWindow/redux/store.ts`) via `initializeStorage()`, not slice `initialState`.

## Validate

- Renderer-only changes: `npm run validate:web`
- Main-only changes: `npm run validate:node`
- Cross-process changes: `npm run validate`
