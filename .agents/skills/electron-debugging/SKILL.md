---
name: electron-debugging
description: Inspect, automate, profile, and debug the running LynxHub Electron application using agent-browser or Chrome DevTools Protocol (CDP port 9333), window metrics helpers, and CLI flags. Use when inspecting live DOM/UI state, taking screenshots, clicking/typing in the app, debugging child overlays, or checking memory/CPU usage.
---

# Electron Debugging & Live Automation

## Ports & Active CDP Targets

In dev mode (`npm run dev`), `src/main/index.ts` automatically passes `--remote-debugging-port=9333`.

- **Dev Vite Server**: `http://localhost:5173/`
- **CDP Endpoints**: `http://127.0.0.1:9333/json/version`, `http://127.0.0.1:9333/json/list`
- **Targets**:
  - Main window: `index.html` (`Home - LynxHub`)
  - Unified child overlay (context menu, tooltips, link preview, share screen, dialogs): `contextMenu.html` (`LynxHub Menu`)
  - QuickWeb floating browser (when created): `quickWeb.html`
  - Splash / Toast windows (while open): `loading.html`, `toast.html`

## Reload vs Full Restart Rule

- **Main / Preload / Storage / IPC changed** (`src/main/**`, `src/preload/**`, `src/common/**`): Electron MUST be restarted. Ask the user to restart `npm run dev` before testing.
- **Renderer-only changed** (`src/renderer/**`): Vite HMR applies automatically, or reload via CDP:
  ```powershell
  agent-browser --cdp 9333 eval 'window.location.reload()'
  ```

## `agent-browser --cdp 9333` Cheat Sheet

> **PowerShell Splatting Caveat**: Bare `@e15` expands as an empty splatted variable in PowerShell. **Always quote element refs** like `'@e15'` or `"@e15"`.

```powershell
# 1. Inspect accessibility tree & interactive refs
agent-browser --cdp 9333 snapshot -i

# 2. Interact (use quoted refs or role/name)
agent-browser --cdp 9333 fill '@e15' "comfy"
agent-browser --cdp 9333 find role button click --name "New tab"

# 3. Evaluate DOM/JS in active target
agent-browser --cdp 9333 eval 'document.title'

# 4. Screenshot to conversation scratch folder (never pollute repo root)
agent-browser --cdp 9333 screenshot "path/to/scratch/app-state.png"

# 5. Switch target (e.g., contextMenu overlay or quickWeb window)
agent-browser --cdp 9333 tab
agent-browser --cdp 9333 tab --url "*contextMenu*"
```

## Tool Selection: `agent-browser` vs `/browser`

| Tool | Attaches To | Use For |
| --- | --- | --- |
| `agent-browser --cdp 9333` | Running LynxHub Electron app | Inspecting/automating main window, tabs, modals, unified child overlay, QuickWeb |
| `browser` subagent / `/browser` | Built-in webview browser | External websites/docs, not Electron's `127.0.0.1:9333` desktop window |

## Process Metrics & Diagnostic CLI Flags

- **From DevTools / CDP Eval**: `src/renderer/mainWindow/index.tsx` attaches helpers on `window`:
  - `await window.getProcessMetrics()` — returns `ProcessMetricsReport` & prints `console.table` of all Electron processes (`Main`, `GPU`, `Utility`, `ContextMenu`, `QuickWeb`, etc.).
  - `window.logProcessMetrics()` — logs the process metrics table to the Node main console.
- **CLI Flags** (`src/main/cli/index.ts`):
  - `--log-metrics` (or `npm run dev:win:metrics`): logs process RAM/CPU metrics every 15s.
  - `--unload-plugins`: boots LynxHub without loading installed modules/extensions (isolates core bugs vs plugin bugs).

## Direct Node.js WebSocket Fallback (No CLI Needed)

```typescript
const targets = await fetch('http://127.0.0.1:9333/json/list').then(r => r.json());
const mainTarget = targets.find((t: any) => t.url.includes('index.html'));
const ws = new WebSocket(mainTarget.webSocketDebuggerUrl);

ws.addEventListener('open', () => {
  ws.send(JSON.stringify({id: 1, method: 'Runtime.evaluate', params: {expression: 'document.title'}}));
});
```
