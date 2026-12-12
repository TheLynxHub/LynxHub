---
name: terminal-and-browser
description: Work on LynxHub session view, terminal emulator (node-pty, LynxTerminal, xterm.js addons, OSC 633/133 shell integration, RichLinkifierAddon, CommandDetectionStore), embedded browser (BrowserManager WebContentsView, webview dialogs, audio/volume, BrowserDownloadManager), BookmarksBar, and QuickWindowManager. Use when modifying `src/renderer/mainWindow/features/session/**`, `src/renderer/mainWindow/features/bookmarks/**`, `src/renderer/mainWindow/components/XTermCore.tsx`, `useXTerm.ts`, `src/main/managers/lynxTerminal.ts`, `src/main/managers/browser.ts`, `src/main/childWindows/quickWeb.ts`, or `src/main/terminal/**`.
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

## Verification

- Type/lint check: `npm run validate` (or `validate:web` / `validate:node` for single-side edits).
- Smoke tests: launch a card (`type: 'both'`), switch between Terminal and Browser, test link clicks / command dots, test `BookmarksBar` visibility & hover tooltips, trigger `window.confirm` in a page, and toggle `QuickWeb` if touched.
