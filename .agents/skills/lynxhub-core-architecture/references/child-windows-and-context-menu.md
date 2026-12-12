# Child Windows & Unified Overlay Runtime

## Architecture Summary

LynxHub splits auxiliary UI between **one unified preloaded `WebContentsView`** (`ChildWindowManager`) and **three standalone `BrowserWindow`s**:

| Surface | Owner (`src/main/childWindows/`) | Renderer Entry (`src/renderer/`) | Window Type |
| --- | --- | --- | --- |
| Context menu, link preview, bookmark tooltip, share-screen picker, dialogs, find/zoom/volume/downloads/confirmations | `childWindowManager.ts` + `contextMenu.ts`, `linkPreview.ts`, `bookmarkTooltip.ts`, `shareScreen.ts` | `contextMenu.html` -> `childWindows/contextMenu/` | Preloaded `WebContentsView` attached to active parent window |
| QuickWeb floating browser | `quickWeb.ts` (`QuickWindowManager`) | `quickWeb.html` -> `childWindows/quickWeb/` | Standalone `BrowserWindow` + `WebContentsView` pool |
| Splash / startup loader | `loading.ts` (`LoadingWindow`) | `loading.html` -> `childWindows/loading/` | Standalone `BrowserWindow` (20+ WebGL/Canvas animations) |
| Error / startup toast prompt | `toast.ts` (`ShowToastWindow`) | `toast.html` -> `childWindows/toast/` | Standalone `BrowserWindow` on demand |

## Unified `ChildWindowManager` (`contextMenu.html`)

- **Warm Preload & Zero-Idle DOM**: `contextMenuManager.createWindow(mainWindow)` calls `childWindowManager.setMainWindow(mainWindow)`, preloading `contextMenu.html` offscreen at startup. Early messages before `did-finish-load` are queued in `pendingMessages` and flushed on load. On hide, renderer resets `activeLayout = undefined` so React DOM unmounts (`null`), keeping idle RAM near zero.
- **Multi-Parent Switching**: `setCurrentParentWindow` switches attachment seamlessly between `mainWindow` and `quickWebWindow`.
- **Dynamic Sizing**: Renderer wraps layouts with `useElementResizing` (`ResizeObserver`), sending `{width, height, dpr, x, y}` to main `resizeContextMenu` which clamps to screen work area and updates `WebContentsView` bounds.
- **Hide & Blur Cleanup**: Hiding (`hide()`, `blur`, or `Escape` via `before-input-event`) also invokes `dialogBlurred()` (`src/main/ipc/dialogsWindow.ts`) so pending synchronous `sendSync` dialogs (`window.prompt/confirm/alert`) never deadlock.
- **Layouts Inside `childWindows/contextMenu/layouts/`**:
  - `right_click/` (Navigation, Edit, Links, Image, TextSelection, PageActions, Suggestions, Utils)
  - `window_dialogs/` (`Prompt.tsx`, `Confirm.tsx`, `Alert.tsx`) — triggered synchronously by `src/preload/webview.js`
  - `FindInPage.tsx`, `BrowserScale.tsx` (zoom), `Volume.tsx`
  - `downloads/` (fed by `BrowserDownloadManager` `will-download` hooks)
  - `TabContextMenu.tsx`, `QuickWebSwitcher.tsx`
  - `LinkPreview.tsx`, `BookmarkTooltip.tsx`, `BookmarkContextMenu.tsx`, `BookmarkFolderMenu.tsx`, `BookmarkEditMenu.tsx`
  - `share_screen/` (non-Linux screen/window picker; Linux uses native OS portal via `desktopCapturer`)
  - `confirm_warn/` (`CloseApp`, `ForceReload`, `ProcessExitSignal`, `TerminateMultipleTabs`, `TerminateProcess`, `TerminateTab`)

## Build & Sync Invariants

When adding or renaming any **standalone** `BrowserWindow`:
1. Add HTML file at `src/renderer/<name>.html` and entry at `src/renderer/childWindows/<name>/index.tsx` wrapped in `<HeroUIProvider>` and `initLocalization(...)`.
2. Register the HTML input in `electron.vite.config.ts` (`renderer.build.rollupOptions.input`).
3. Add main controller under `src/main/childWindows/` and store reference in `classHolder` if needed.
4. Fan out dark-mode updates in `notifyAllWindowsDarkMode` (`src/main/ipc/application.ts`) and language updates in `LocalizationManager.broadcastLanguageChange` (`src/main/managers/localization.ts`).

When adding a **new layout to the unified overlay** (`contextMenu.html`):
1. Add `MenuTypes` key in `src/renderer/childWindows/contextMenu/consts.ts` and payload field in `types.ts` + `redux/reducer.ts`.
2. Listen to the show IPC event in `useShowEvents.ts` and render the layout in `App.tsx`.
3. Send via `sendToContextMenu` / `sendToBookmarkTooltip` / `sendToLinkPreview` / `sendToShareScreen` (`src/main/ipc/sender.ts`).
