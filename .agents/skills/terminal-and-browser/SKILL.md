---
name: terminal-and-browser
description: Work on LynxHub session view, terminal emulator (node-pty, LynxTerminal, xterm.js addons, OSC 633/133 shell integration, RichLinkifierAddon, CommandDetectionStore), embedded browser (BrowserManager WebContentsView, webview dialogs, audio/volume, BrowserDownloadManager), Chrome & Edge browser extensions (BrowserExtensionManager, chromeExtension preload, CRX installer, popups, context menu items), BookmarksBar, and QuickWindowManager. Use when modifying `src/renderer/mainWindow/features/session/**`, `src/renderer/mainWindow/features/bookmarks/**`, `src/renderer/mainWindow/components/XTermCore.tsx`, `useXTerm.ts`, `src/main/managers/lynxTerminal.ts`, `src/main/managers/browser.ts`, `src/main/browserExtensions/**`, `src/preload/chromeExtension.ts`, `src/main/childWindows/quickWeb.ts`, or `src/main/terminal/**`.
---

# Terminal, Browser, Bookmarks & QuickWeb

## Architecture Overview

A running session (`SessionView` in `src/renderer/mainWindow/features/session/index.tsx`) renders:
1. `<SessionTopBar>` (`topBar/`): switches between `<TerminalTopBar>` and `<BrowserTopBar>` plus `<SharedTopBar>` (view switch when `type === 'both'`, terminate process, download badge).
2. `<BookmarksBar runningCard={runningCard} />` (also mounted in `AppPages` when `visibility === 'always'`).
3. `<Terminal>` (if `type !== 'browser'`) and `<Browser>` (if `type !== 'terminal'`).

## Terminal Runtime

### File Map
- Main PTY process: `src/main/managers/lynxTerminal.ts` (`LynxTerminal` + `DataBatcher`)
- PTY IPC & lifecycle: `src/main/ipc/pty.ts`, `src/main/ipc/methods/pty.ts`, `src/renderer/shared/ipc/pty.ts`
- Shell integration scripts: `src/main/terminal/scripts/shellIntegration.{ps1,zsh}` & `shellIntegration-bash.sh`
- XTerm wrapper: `src/renderer/mainWindow/components/XTermCore.tsx`, `src/renderer/mainWindow/components/useXTerm.ts`
- Terminal UI & hooks: `src/renderer/mainWindow/features/session/terminal/index.tsx`, `hooks/*`
- Addons: `terminal/addons/` (`ShellIntegrationAddon.ts`, `RichLinkifierAddon.ts`, `LineNumbersAddon.ts`, `DecorationAddon.ts`)
- Command detection & UI: `terminal/commandDetection/` (`CommandDetectionStore.ts`, `TerminalCommand.ts`), `terminal/components/` (`CommandDetailsPopover.tsx`, `TermLinkTooltip.tsx`, `TerminalStickyScroll.tsx`, `TermStickers.tsx`)

### Key Mechanics & Gotchas
- **Batched PTY Output**: `LynxTerminal` buffers output via `DataBatcher` before pushing `pty-on-data` over IPC to avoid flooding renderer frames (`ipcThrottling` setting).
- **ConPTY**: `useConpty` (`auto` | `true` | `false`) controls Windows ConPTY mode in `node-pty.spawn`.
- **Shell Integration**: `ShellIntegrationAddon` parses OSC `633` (VS Code) and OSC `133` (FinalTerm) emitted by `src/main/terminal/scripts/shellIntegration.*` to drive `CommandDetectionStore` (exit codes, durations, running dots, sticky scroll, command navigation) and live CWD sync (`tabsActions.setTabCwd`).
- **Rich Linkifier**: `RichLinkifierAddon` detects Windows/Unix paths, CWD-relative paths with `:line:col`, `file://` URIs, and bare IPv4 addresses, caching existence checks and opening tooltips/editors.
- **Channel Gotcha**: In `src/common/consts/ipcChannels/pty.ts`, `customProcess` and `emptyProcess` share the channel string `'pty-custom-process'` (`customPtyProcess` branches when `file` is omitted). Do not split or rename without updating both main and renderer listeners together.
- **Auto-Close on Exit**: `usePtyExitListener` (`hooks/usePtyExitListener.ts`) closes the tab via `useRemoveTab({id})` when `terminal.closeTabOnExit` is true.

## Embedded Browser Runtime

### File Map
- Main manager: `src/main/managers/browser.ts` (`BrowserManager`), `src/main/ipc/browser.ts`, `src/main/ipc/methods/volume.ts`
- Webview dialog preload: `src/preload/webview.js`, main sync dialog bridge: `src/main/ipc/dialogsWindow.ts`
- Downloads: `src/main/childWindows/browserDownloadManager.ts`, `src/main/ipc/downloadManager.ts`
- Renderer browser: `src/renderer/mainWindow/features/session/browser/` (`index.tsx`, `BrowserHome.tsx`, `BrowserError.tsx`, `BrowserViewPlaceholder.tsx`, `hooks/useBrowser.ts`)
- Renderer events: `src/renderer/mainWindow/hooks/events/useBrowserEvents.ts`, `src/renderer/mainWindow/hooks/volume.tsx`

### Key Mechanics & Gotchas
- **Bounds & Visibility**: `BrowserViewPlaceholder` uses `useElementResizing(browserIpc.send.resizeBrowserView)` to sync the native `WebContentsView` bounds to the DOM box. View visibility turns on only when `hasAddress && !failedLoad && currentUrl !== 'about:blank' && isActiveTab && currentView === 'browser'`.
- **URL Guard**: `useBrowser` computes `finalAddress = customAddress || webUIAddress` and navigates only when `finalAddress` changes to avoid redirect loops.
- **Persistent Partition**: Embedded browser views use `persist:lynxhub_browser`.
- **Sync Dialog Bridge (`prompt`/`confirm`/`alert`)**: `src/preload/webview.js` overrides `window.prompt/confirm/alert` with `ipcRenderer.sendSync(...)`, which triggers `listenDialogsWindow()` -> unified `ChildWindowManager` (`contextMenu.html`). Blur/hide calls `dialogBlurred()` to return safe defaults (`null`/`false`) so renderer execution never hangs.
- **Volume Control**: Main applies tab mute via `webContents.setAudioMuted` and per-tab volume by injecting JS across existing and `MutationObserver`-watched `<audio>`/`<video>` tags; `volume` Redux slice tracks `tabVolumes`, `tabMuted`, `tabAudioPlaying`, `globalMuted`.

## Bookmarks Bar

- **Persistence**: Stored in SQLite `browser_bookmarks` table (`src/main/storage/storageOperations.ts`), exposed via `src/main/ipc/bookmarks.ts` and `src/renderer/shared/ipc/bookmarks.ts`.
- **Renderer**: `useBookmarks` (`features/bookmarks/useBookmarks.ts`) syncs `bookmarks` Redux slice (`tree`, `all`, `visibility`, `newTabBehavior`).
- **UI**: `BookmarksBar.tsx`, `BookmarkItem.tsx`, `BookmarkFolder.tsx` (supports drag reorder, hover `BookmarkTooltip`, folder popup `BookmarkFolderMenu`, and context menu `BookmarkContextMenu` / `BookmarkEditMenu` inside unified `contextMenu.html`).

## QuickWeb Floating Window

- **Main (`src/main/childWindows/quickWeb.ts`)**: `QuickWindowManager` manages a standalone frameless `BrowserWindow` (`quickWeb.html`) toggled by a configurable global shortcut (`quickWeb.globalHotkey`).
- **View Pooling**: Maintains `viewsPool` (`WebContentsView` keyed by `item.id` or URL); preloads items with `preload: true` (`preloadMarkedItems`) and tears down non-preloaded views on hide (`cleanupNonPreloadedViews`).
- **Session Isolation**: Uses `persist:lynxhub_quickweb` when `sessionType === 'isolated'`, or shares `persist:lynxhub_browser` when `'default'`.
- **Context Menu & Switcher**: Attaches `contextMenuManager.listenForMenu(view.webContents)` with `setCurrentParentWindow` so right-clicking inside QuickWeb opens the unified `ChildWindowManager` menu over the QuickWeb window. `QuickWebSwitcher` renders inside `contextMenu.html`.

## Browser Extensions (Chrome & Edge)

### File Map
- Shared contracts & channels: `src/common/types/browserExtensions.ts`, `src/common/consts/ipcChannels/browserExtensions.ts`
- Extension preload (frame + MV3 service worker): `src/preload/chromeExtension.ts` (bundled to `out/preload/chromeExtension.cjs` via `electron.vite.config.ts`)
- Main runtime: `src/main/browserExtensions/` — `index.ts` (`BrowserExtensionManager`), `apiBridge.ts` (`ChromeExtensionApiBridge`), `popupManager.ts` (`ExtensionPopupManager`), `crxParser.ts`, `crxInstaller.ts`, `manifestUtils.ts`
- Main IPC & hooks: `src/main/ipc/browserExtensions.ts`, `src/main/managers/browser.ts`, `src/main/childWindows/quickWeb.ts`, `src/main/childWindows/contextMenu.ts`
- Renderer IPC, Redux & hooks: `src/renderer/shared/ipc/browserExtensions.ts`, `src/renderer/mainWindow/redux/reducers/browserExtensions.ts`, `src/renderer/mainWindow/hooks/events/useBrowserExtensionEvents.ts`
- Renderer UI: `BrowserExtensionsBar.tsx` (toolbar icons/badges, Puzzles button, store install pill), `childWindows/quickWeb/App.tsx`, `childWindows/contextMenu/layouts/{right_click/ExtensionItems.tsx,browser_extensions_menu/,extension_icon_menu/}`, and `pages/settings/items/browser/extensions/` (`index.tsx`, `InstallExtensionModal.tsx`, `ExtensionDetailsModal.tsx`)

### Key Invariants & Gotchas
- **Naming Distinction**: Chrome/Edge browser extensions always use the `BrowserExtension*` / `browserExtensions` naming and `BrowserExtensions/` app folder; LynxHub's own app plugins remain `ExtensionManager` (`src/main/plugins/extensions/`).
- **Preload Registration Order**: `BrowserExtensionManager.init()` MUST call `session.registerPreloadScript` for BOTH `type: 'frame'` and `type: 'service-worker'` (scoped with `matches: ['chrome-extension://*/*']`) BEFORE calling `session.extensions.loadExtension(...)`, otherwise MV3 service workers boot without the bridge.
- **Bridge API Coverage**: Electron 45 natively provides `runtime`, `storage`, `scripting`, `alarms`, `declarativeNetRequest`, `webRequest`, `i18n`, `management`, and partial `tabs`, but stubs `chrome.action` as no-ops and omits `chrome.extension.isAllowedFileSchemeAccess`/`isAllowedIncognitoAccess`, `contextMenus`, `windows`, `webNavigation`, `cookies`, `notifications`, `commands`, `permissions`, `sidePanel`, and `runtime.openOptionsPage`. Keep `src/preload/chromeExtension.ts` exposing its internal `__lynxExtBridge__` (never `window.electron`, avoiding collision with `webview.js`) and tracking event listeners in the main world so `removeListener` preserves function identity across `contextBridge`.
- **Popups & QuickWeb Blur Guard**: `ExtensionPopupManager` hosts popups in a dedicated sandboxed frameless child `BrowserWindow` in the extension's persistent session (NEVER inside `ChildWindowManager`, which runs on `defaultSession` with `sandbox: false`). `QuickWindowManager` guards `hideOnBlur` with `browserExtensionManager.isPopupOpen()` so clicking an extension icon in QuickWeb does not hide the QuickWeb window.
- **Reload & `allowFileAccess`**: Electron's internal `chrome.runtime.reload()` drops `allowFileAccess`; always unload (`removeExtension`) and re-load (`loadExtension(path, {allowFileAccess})`) explicitly when reloading or toggling file access.
- **Linux/macOS `--noSandbox` Dev Caveat**: Electron's `service-worker` preload scripts require Chromium's sandbox enabled (`sandbox: true`). Running `npm run dev` on Linux/macOS (`dev:default` passes `--noSandbox`) disables MV3 service-worker preload execution; Windows `dev:win32` runs sandboxed by default.

## Verification

- Type/lint check: `npm run validate` (or `validate:web` / `validate:node` for single-side edits).
- Smoke tests: launch a card (`type: 'both'`), switch between Terminal and Browser, test link clicks / command dots, test `BookmarksBar` visibility & hover tooltips, trigger `window.confirm` in a page, and toggle `QuickWeb` if touched.
