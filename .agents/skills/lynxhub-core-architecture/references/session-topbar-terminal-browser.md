# Session Topbar, Terminal, Browser

## Scope

Use this reference for session runtime behavior: topbar composition, terminal UI/backend, browser UI/backend, and their IPC coordination.

## Code Map

- Session root: `src/renderer/mainWindow/features/session/index.tsx`
- Session topbar:
`src/renderer/mainWindow/features/session/topBar/index.tsx`
`src/renderer/mainWindow/features/session/topBar/shared/index.tsx`
`src/renderer/mainWindow/features/session/topBar/browser/index.tsx`
`src/renderer/mainWindow/features/session/topBar/terminal/index.tsx`
- Terminal view and hooks:
`src/renderer/mainWindow/features/session/terminal/index.tsx`
`src/renderer/mainWindow/features/session/terminal/hooks/*`
- XTerm core:
`src/renderer/mainWindow/components/XTermCore.tsx`
`src/renderer/mainWindow/components/useXTerm.ts`
- Browser view and hook:
`src/renderer/mainWindow/features/session/browser/index.tsx`
`src/renderer/mainWindow/features/session/browser/hooks/useBrowser.ts`
- Browser/PTY IPC wrappers:
`src/renderer/shared/ipc/browser.ts`
`src/renderer/shared/ipc/pty.ts`
- Main browser/PTY implementations:
`src/main/ipc/browser.ts`
`src/main/managers/browser.ts`
`src/main/ipc/pty.ts`
`src/main/ipc/methods/pty.ts`
`src/main/managers/lynxTerminal.ts`

## Topbar Composition

- `SessionTopBar` always renders:
1. View-specific controls (`TerminalTopBar` or `BrowserTopBar`)
2. Shared controls (`SharedTopBar`)
- Shared controls include:
- View switch (`type === both`)
- Terminate button (`type === both || terminal`)
- Download manager indicator/button
- View state source of truth: `cards.runningCard[].currentView`.

## Terminal Runtime

### UI Stack

- `Terminal` renders `XTermCore` and hook pipeline:
1. Hotkey filtering (`useTerminalHotkeys`)
2. Clipboard (`useTerminalClipboard`)
3. URL catch integration (`useTerminalBrowserIntegration`)
4. Progress mapping (`useTerminalProgress`)
5. Resize handling (`useTerminalResize`)
6. Ready/setup (`useTerminalSetup`)

### Packages In Use

- `@xterm/xterm`
- `@xterm/addon-fit`
- `@xterm/addon-search`
- `@xterm/addon-serialize`
- `@xterm/addon-progress`
- `@xterm/addon-clipboard`
- `@xterm/addon-web-links`
- `@xterm/addon-unicode11`
- `@xterm/addon-webgl` + `@xterm/addon-canvas` fallback
- `@xterm/addon-ligatures` (optional)
- `node-pty` (main process)

### Renderer <-> Main PTY Flow

Renderer writes:

- `ptyIpc.process/customProcess/emptyProcess/customCommands`
- `ptyIpc.write`, `ptyIpc.resize`, `ptyIpc.clear`, `ptyIpc.stop`

Main handles:

- `src/main/ipc/pty.ts` dispatches into `src/main/ipc/methods/pty.ts`
- Active PTYs tracked in `ptyProcesses` array
- Per-session process implemented by `LynxTerminal` (`node-pty.spawn`)

Main emits back:

- `pty-on-data` -> terminal output
- `pty-on-title` -> tab title updates
- `pty-on-exit` -> optional tab auto-close via `AppPages` effect

### Important PTY Gotcha

In `src/common/consts/ipcChannels/pty.ts`, `customProcess` and `emptyProcess` currently share the same channel string (`pty-custom-process`).
This works because `customPtyProcess` exits early when `file` is missing.
Do not change this without coordinated migration across renderer + main listeners.

## Browser Runtime

### UI Behavior

- Browser hook (`useBrowser`) computes `finalAddress = customAddress || webUIAddress`.
- URL loads only when `finalAddress` changes, to avoid redirect loops.
- Empty state uses `about:blank`.
- Browser webview visibility is driven by:
`hasAddress && !failedLoad && currentUrl !== about:blank && isActiveTab && currentView === browser`.

### Main Browser Manager

- Browser instances are `WebContentsView` objects in `BrowserManager`.
- Persistent session partition: `persist:lynxhub_browser`.
- Webview preload: `src/preload/webview.js` (prompt/confirm/alert bridging).
- Key listeners wired per browser:
- navigation / canGo back-forward
- loading state
- title and favicon updates
- fail-load handling
- zoom changes
- find-in-page result forwarding
- media play/pause -> audio state updates

### Browser UI <-> Backend Interaction

- Renderer uses `browserIpc.send.*` for navigation/control.
- Main `listenBrowser` wires those into `BrowserManager`.
- Main emits `onUrlChange`, `onTitleChange`, `onFavIconChange`, `isLoading`, `onCanGo`, `onDomReady`.
- Renderer `useBrowserEvents` maps those into tab/card Redux state.

### Volume and Audio

- Volume menu emits tab-level updates through browser IPC channels.
- Main applies muted state via `webContents.setAudioMuted`.
- Main applies volume via injected JS to `audio/video` elements, including future elements via `MutationObserver`.
- Renderer tracks per-tab volume/mute/playing in `volume` slice.

## Safe Change Checklist

- Topbar change: verify terminal and browser modes still render shared controls.
- Terminal change: verify PTY create/write/resize/stop and output flow.
- Browser change: verify create/remove/load/visibility and tab activation focus.
- Address bar change: verify back/forward and blank-page behavior still sync custom address safely.
- Volume change: verify context menu updates, main application, and Redux sync.
