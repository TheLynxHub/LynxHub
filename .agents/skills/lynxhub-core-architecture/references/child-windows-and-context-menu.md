# Child Windows and Context Menu Runtime

## Scope

Use this reference when changing child-window behavior, context-menu flows, window-dialog bridging (`prompt/confirm/alert`), link preview, share-screen selector, toast, or loading-window lifecycle.

## Code Map

- Child-window build entries:
`electron.vite.config.ts`
`src/renderer/*.html`
`src/renderer/childWindows/**`
- Child-window runtime owners:
`src/main/childWindows/childWindowManager.ts` (Unified WebContentsView host)
`src/main/childWindows/contextMenu.ts`
`src/main/childWindows/linkPreview.ts`
`src/main/childWindows/shareScreen.ts`
`src/main/childWindows/bookmarkTooltip.ts`
`src/main/childWindows/loading.ts`
`src/main/childWindows/toast.ts`
`src/main/childWindows/browserDownloadManager.ts`
- Child-window manager container and creation points:
`src/main/managers/classHolder.ts`
`src/main/mainWindow/index.ts`
`src/main/index.ts`
`src/main/appLifecycle.ts`

## Child Window Model

All child overlays in LynxHub are unified into a single `WebContentsView` hosted by `ChildWindowManager`:

1. One HTML entry: `src/renderer/contextMenu.html`
2. One renderer entrypoint: `src/renderer/childWindows/contextMenu/index.tsx`
3. One unified main-process host: `src/main/childWindows/childWindowManager.ts` with feature managers (`contextMenu`, `bookmarkTooltip`, `linkPreview`, `shareScreen`).
4. Typed IPC wrappers in `src/renderer/shared/ipc/*` and `src/main/ipc/*`

### Ownership and Creation

- `loading`: created early in `src/main/index.ts` before full app startup and closed on main window ready-to-show. Uses a standalone `BrowserWindow`.
- `toast`: created on demand by calling `ShowToastWindow(...)`; standalone `BrowserWindow`.
- `childWindowManager`: central container created in `classHolder.initializeManagers()`. Preloads a single `WebContentsView` offscreen on main window startup (`setMainWindow`), unloads React DOM on hide for ultra-low memory, buffers early IPC messages, and stays warm for instant fast-shows on all user interactions.
- `contextMenu`, `linkPreview`, `bookmarkTooltip`, `shareScreen`: feature managers that route through `childWindowManager`.
- `browserDownloadManager`: session-bound controller that feeds download state into the context-menu downloads layout and renderer badge.

### Unified WebContentsView Child Window Architecture

To provide 100% UI consistency, instant response times, ultra-low memory footprint, zero focus-stealing issues, and feature parity across all platforms:
1. A single preloaded `WebContentsView` attached to `mainWindow.contentView` (or `parentWindow.contentView`) serves `contextMenu`, `bookmarkTooltip`, `linkPreview`, and the non-Linux `shareScreen` selector.
2. The view is preloaded offscreen at startup during `setMainWindow` so that initial user clicks/hovers never drop events or suffer cold-start latency.
3. When hidden, the view unloads all rendered React DOM nodes (`activeLayout = undefined`, rendering `null`), keeping RAM consumption negligible.
4. Screen sharing on Linux is handled natively by the OS portal via `desktopCapturer`.
5. `loading` window is the only child window using a standalone `BrowserWindow` because it appears during initial app launch before `mainWindow` is initialized.

### Build-Time Invariants

When adding or renaming a child window, update all of these together:

1. `electron.vite.config.ts` renderer `build.rollupOptions.input`
2. `src/renderer/<window>.html`
3. `src/renderer/childWindows/<window>/index.tsx`
4. Main owner in `src/main/childWindows/**` and creation wiring

### Theme Synchronization

Dark-mode fan-out is centralized in `src/main/ipc/application.ts` (`notifyAllWindowsDarkMode`).
If a child window should react to theme changes, make sure it is included there and uses `useDocumentDarkMode` (directly or through `HeroUIProvider`).

## Context Menu End-to-End Flow

### 1. Source Registration (WebContents -> context menu event)

- Each browser tab creates a `WebContentsView` in `BrowserManager.createBrowser(...)`.
- `BrowserManager` calls `contextMenuManager.listenForMenu(webContents)`.
- `listenForMenu` subscribes to Electron `'context-menu'` on that `webContents`.
- On event, it sends:
`contextMenuIpc.send.rightClick(params, navHistory, contents.id)`.

Important:

- `contents.id` is the key that lets main process route actions back to the right tab.
- `ContextMenuManager` tracks live webContents and removes destroyed ones.

### 2. Show Request (main -> context window renderer)

- `contextMenuIpc.send.rightClick(...)` routes through `sendToContextMenu(...)`.
- In child-window renderer, `useShowEvents()` receives `context:rightClick`.
- It computes available sections from `ContextMenuParams` and dispatches `showLayout(...)`.
- It calls `showContextWindow()` -> `contextMenuIpc.send.showWindow()`.
- Main handler (`listenContextMenu`) calls `contextMenuManager.showContextMenu()`.

### 3. Positioning and Sizing

- `showContextMenu()`:
1. chooses position (`customContextPosition` or current cursor)
2. clamps into display work area
3. fades in by opacity animation
- Renderer-side `App.tsx` uses `ResizeObserver` and sends content dimensions + DPR via `resizeWindow`.
- Main-side `resizeContextMenu(...)` clamps to safe bounds and calls `setContentSize`.

Do not remove DPR scaling or clamps. They prevent blurred sizing and extreme values.

### 4. Hide Rules

Context menu hides on:

- explicit `contextMenuIpc.send.hideWindow()`
- context window blur (`contextMenuWindow.on('blur')`)
- Escape key (`before-input-event`)

`hideContextMenu(...)` also calls `dialogBlured()` so pending sync dialog calls (`prompt/confirm/alert`) resolve with default values if window loses focus.

### 5. Action Routing (renderer menu item -> main action)

Renderer UI sends through `src/renderer/shared/ipc/contextMenu.ts`.
Main handlers live in `src/main/ipc/contextMenu.ts`.

Core mappings:

- edit actions (`copy/cut/paste/selectAll/undo/redo`) -> target `WebContents` methods
- navigation (`back/forward/refresh`) -> target `navigationHistory` / reload
- element inspect -> `webContents.inspectElement(x, y)`
- link/image commands -> new tab, download, clipboard
- process/tab controls (`stopAI`, `relaunchAI`, `removeTab`) -> forwarded to main-window renderer via `onStopAI/onRelaunchAI/onRemoveTab`

Main-window consumers:

- `useContextEvents` handles stop/relaunch process flows.
- tabs layout listens for `onRemoveTab`.

### 6. Programmatic Open Flows (not right-click)

These flows set a custom position, then trigger a specific layout:

- browser topbar search: `browserIpc.send.openFindInPage(...)`
- browser topbar zoom: `browserIpc.send.openZoom(...)`
- browser topbar volume: `browserIpc.send.openVolume(...)`
- terminate process button: `contextMenuIpc.send.openTerminateProcess(...)`
- tab close confirmation path: `contextMenuIpc.send.openTerminateTab(...)`
- window close confirmation path: `contextMenuIpc.send.openCloseApp()`
- download badge button: `downloadManagerIpc.send.openMenu()`

Main wiring is in `listenForBrowserChannels(...)` and `listenContextMenu(...)`.

## Context Menu Layout Notes

- Layout switch state lives in child-window Redux (`activeLayout`, `windowWidth`, payload structs).
- `showLayout(...)` resets state to initial defaults but preserves `downloads`.
- Right-click item buttons use `createActionHandler(...)` to hide menu before performing action.
- `FindInPage` keeps searching while open and clears selection on blur/unmount.
- `BrowserScale` and `Volume` intentionally keep menu open while values change.
- Confirm layouts update app settings (`closeConfirm`, `terminateAIConfirm`, `closeTabConfirm`) via storage IPC.

## Dialog Bridge (`window.prompt/confirm/alert`)

Flow:

1. Browser webview preload (`src/preload/webview.js`) overrides `window.prompt/confirm/alert` with synchronous `ipcRenderer.sendSync(...)`.
2. Main `listenDialogsWindow()` receives sync event, sets centered custom context position, and sends show event to context window.
3. Context window renders `Prompt`, `Confirm`, or `Alert` layout.
4. `Prompt`/`Confirm` send explicit result events; `Alert` resolves through blur/hide fallback.
5. Main sets `event.returnValue` for the original sync call.

Fallback safety:

- If dialog window blurs/closes before user action, `dialogBlured()` returns default values (`null` for prompt/alert, `false` for confirm).

Do not break this synchronous return path unless all callers are migrated off `sendSync`.

## Downloads in Context Menu

- `BrowserDownloadManager` listens to Electron `will-download` and tracks active items.
- It forwards `onDlStart/onProgress/onDone` to context menu renderer and count updates to main renderer badge.
- Context-menu downloads layout dispatches pause/resume/cancel/open/clear commands via download IPC.
- When list becomes empty, main download manager hides context menu to avoid stale empty panel.

## Safe Change Checklist

- If adding/changing context-menu actions:
1. update channel constants (`src/common/consts/ipcChannels/contextMenu.ts`)
2. update renderer wrapper (`src/renderer/shared/ipc/contextMenu.ts`)
3. update main wrapper/listeners (`src/main/ipc/contextMenu.ts`)
4. update context-menu UI layout and any main-window consumers
- If action targets a browser tab, keep `id: number` flow to `getContentById(id)`.
- If action targets a card/tab model, keep `id/tabId: string` flow to renderer reducers/hooks.
- Preserve destroyed-window guards before `BrowserWindow`/`WebContents` calls.
- Preserve listener cleanup on unmount/closed events.
- If adding child windows, include dark-mode propagation if needed.

## Manual Verification

Run these after changes touching child windows or context menu:

1. Right-click on normal page, link, image, and selected text; verify section composition and actions.
2. Open Find, Zoom, Volume from topbar; verify placement near button and live behavior.
3. Trigger close-app, terminate-process, terminate-tab confirmations; verify setting toggles and control-key bypass paths.
4. Trigger `window.prompt`, `window.confirm`, `window.alert` inside browser tab; verify synchronous result behavior and blur fallback.
5. Start and clear downloads; verify badge count, downloads panel updates, and auto-hide on empty.
6. Move, resize, blur, and refocus main window while link preview/context menu is open; verify no stuck windows.
7. Toggle dark mode; verify affected child windows update theme classes.
