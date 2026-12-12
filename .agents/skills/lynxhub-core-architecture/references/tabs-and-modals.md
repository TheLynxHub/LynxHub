# Tabs, Tab-Scoped Modals & Session Restore

## Code Map

- Tab slice & selectors: `src/renderer/mainWindow/redux/reducers/tabs.ts` (`useTabsState`, `useTabCwd`)
- Tab context: `src/renderer/mainWindow/layouts/tabs/TabContext.tsx` (`TabContext`, `useCurrentTabId`)
- Tab container wrapper: `src/renderer/mainWindow/layouts/TabWrapper.tsx` (`#${tabID}_wrapper`)
- Tab strip & reorder UI: `src/renderer/mainWindow/layouts/tabs/index.tsx`, `Item.tsx`, `New.tsx`
- Canonical close teardown: `src/renderer/mainWindow/layouts/tabs/utils.tsx` (`useRemoveTab`)
- Content router: `src/renderer/mainWindow/layouts/AppPages.tsx`
- Main layout shell: `src/renderer/mainWindow/layouts/MainContents.tsx`
- Tab-scoped modal primitives: `src/renderer/mainWindow/components/TabModal.tsx`, `src/renderer/mainWindow/components/TabAlertDialog.tsx`
- Global modals container: `src/renderer/mainWindow/components/modals/index.tsx`, `redux/reducers/modals.ts`
- Session restore & crash recovery: `redux/reducers/session.ts`, `hooks/useSessionRestore.ts`, `hooks/useSessionSnapshotTracker.ts`, `utils/sessionRestoreHelper.ts`, `components/session/CrashRestoreBanner.tsx`

## Tabs Runtime Model

- `tabs` slice holds `tabs[]`, `activeTab`, `activePage`, `prevTab`.
- `addTab` ensures unique IDs (`base`, `base_1`, ...). `removeTab` selects neighbor tab or falls back to `defaultTabItem` so `tabs` is never empty.
- `MainContents` maps every open tab inside `<TabWrapper tabID={tab.id} isActive={isActive}>`, toggling `flex flex-row` vs `hidden` on `<div id="${tabID}_wrapper">` while preserving mounted child state and terminal/browser sessions.
- Inside `<TabWrapper>`, `<AppPages>` renders:
  1. `<RunningView>` (`extensionsData.runningAI.container ?? SessionView`) if `cards.runningCard` has an entry matching `tabID`.
  2. Otherwise `<BookmarksBar />` (when `visibility === 'always'`) plus the matching page from `extensionsData.router.pages`, `extensionsData.router.replace`, or `PageComponents`.

## Canonical Tab Removal (`useRemoveTab`)

Always use `useRemoveTab()` when closing a tab:
1. Stops PTY via `ptyIpc.stop(running.id)` if `running.type !== 'browser'`.
2. Clears window progress bar (`applicationIpc.send.setProgressBar(-1)`) if the active tab had progress.
3. Pushes entry to `sessionActions.pushClosedTab` (so `Reopen Closed Tab` works).
4. Dispatches `tabsActions.removeTab(tId)`, `cardsActions.stopRunningCard({tabId: tId})`, `volumeActions.removeTab(tId)`, and `browserIpc.send.removeBrowser(tId)`.

## Tab-Scoped Modals (`TabModal` & `TabAlertDialog`)

LynxHub uses HeroUI v3 portals scoped to the owning tab rather than global modal overlays:
- Both `TabModal` and `TabAlertDialog` resolve the target container via:
  `explicitTabId ?? useCurrentTabId() ?? anchorRef.closest('[id$="_wrapper"]') ?? document.body`.
- They wrap HeroUI `<Modal.Backdrop>` / `<AlertDialog.Backdrop>` in `<UNSAFE_PortalProvider getContainer={getContainer}>`, then wrap `{children}` inside the dialog in `<UNSAFE_PortalProvider getContainer={() => document.body}>` so nested dropdowns/tooltips escape `overflow-hidden`.
- When rendered outside a `TabWrapper` (e.g. `StarRepoModal`, `RestartModal` inside `components/modals/index.tsx`), `getContainer` cleanly falls back to `document.body`.
- Global `modals` Redux slice only tracks `updateApp` and `restartModal`. Card-level modals store open/close state in per-card Zustand `useCardStore` (`overlayStates`).

## Session Restore & Crash Recovery

- Main process (`src/main/index.ts`) checks `storageManager.isCleanExit()` on boot; if false, copies `'current'` snapshot to `'crashed'` in SQLite `session_storage`, then calls `markCleanExit(false)`. Clean quit marks `markCleanExit(true)` and saves `'last_closed'`.
- `useSessionSnapshotTracker` saves debounced (500 ms) `'current'` snapshots via `sessionIpc.saveSnapshot`.
- `useSessionRestore` runs once on renderer boot: checks `sessionIpc.getCrashStatus()`, handles `restoreOnCrash` (`'always' | 'ask' | 'never'`, showing `CrashRestoreBanner` on `'ask'`), or applies `startupBehavior` (`'home' | 'last_page' | 'restore_session'`).
