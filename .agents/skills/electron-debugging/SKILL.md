---
name: electron-debugging
description: Inspect, automate, test, and debug the running LynxHub Electron application using agent-browser or Chrome DevTools Protocol (CDP port 9333). Use when inspecting UI elements, verifying renderer state, taking screenshots, simulating clicks/inputs, running DOM eval expressions, or diagnosing dev runtime issues.
---

# Electron Debugging & UI Automation

Guide for inspecting, automating, and debugging the running LynxHub Electron application during development using `agent-browser` and Chrome DevTools Protocol (CDP).

## Environment Ports & Architecture

- **Renderer Dev Server**: Vite serves the UI at `http://localhost:5173/`.
- **Electron Remote Debugging (CDP)**: Electron runs with `--remote-debugging-port=9333`.
  - Endpoint info: `http://127.0.0.1:9333/json/version`
  - Active targets: `http://127.0.0.1:9333/json/list`
  - Common active targets:
    - **Main Window** (`Home - LynxHub`, URL: `http://localhost:5173/index.html`)
    - **Context Menu Child Window** (`LynxHub Menu`, URL: `http://localhost:5173/contextMenu.html`)

## App Restart vs Window Reload Rules

- **Main Process Changes**: If any files in the main process (`src/main/**`, SQLite schemas/defaults, main IPC handlers, etc.) change, Electron requires a **full app restart**. Tell the user to restart the app before starting tests.
- **Renderer-Only Changes**: If changes were solely in the renderer process (`src/renderer/**`), a simple window reload (`agent-browser --cdp 9333 eval 'window.location.reload()'`) or Vite HMR is sufficient.

---

## Automation with `agent-browser`

`agent-browser` connects directly to Electron via `--cdp 9333`.

### 1. Inspecting the App (Snapshot)

Always start by generating an accessibility tree snapshot with interactive element references:

```powershell
agent-browser --cdp 9333 snapshot -i
```

### 2. Interacting with Elements

> [!IMPORTANT]
> **PowerShell Splatting Caveat**: In PowerShell, bare `@e1` evaluates to empty splatting variables. **Always quote ref arguments** as `'@e15'` or `"@e15"`.

```powershell
# Type into searchbox (chaining snapshot + fill)
agent-browser --cdp 9333 snapshot -i && agent-browser --cdp 9333 fill '@e15' "llama"

# Click by role or accessible name (resilient across separate process executions)
agent-browser --cdp 9333 find role button click --name "Clear search"
agent-browser --cdp 9333 find role button click --name "New tab"
```

### 3. Evaluating DOM / JavaScript Expressions

Run direct JavaScript expressions inside the active Electron window:

```powershell
# Read count of open tabs or buttons
agent-browser --cdp 9333 eval 'document.querySelectorAll("[aria-label=\"Close tab\"]").length'

# Programmatically trigger clicks or dispatch events
agent-browser --cdp 9333 eval 'document.querySelectorAll("[aria-label=\"Close tab\"]")[1].click()'
```

### 4. Taking Screenshots

Capture the live state of the app window for visual verification:

```powershell
agent-browser --cdp 9333 screenshot "devFiles/app-state.png"
```

---

## Targeting Child Windows (Context Menu, Popups)

To list and switch between targets (e.g., if multiple windows or webviews are open):

```powershell
# List all targets in agent-browser
agent-browser --cdp 9333 tab

# Switch to a target by index or URL pattern
agent-browser --cdp 9333 tab --url "*contextMenu*"
```

---

## Tooling Differences: `agent-browser` vs `/browser`

| Tool | Target | Protocol / Mechanism | Use Case |
| :--- | :--- | :--- | :--- |
| **`agent-browser --cdp 9333`** | **LynxHub Electron Desktop App** | Direct CDP connection to port `9333` | Testing, inspecting, automating the desktop client UI, tabs, modals, and hot-reloaded views. |
| **`/browser`** | **External Google Chrome** | Port `9222` (`DevToolsActivePort`) | Automating web pages in standalone Chrome. Cannot attach directly to Electron's port `9333`. |

---

## Direct WebSocket CDP Inspection (No External CLI Fallback)

If `agent-browser` is not available, connect directly using Node.js's built-in `WebSocket`:

```typescript
const targets = await fetch('http://127.0.0.1:9333/json/list').then(r => r.json());
const mainTarget = targets.find(t => t.url.includes('index.html'));
const ws = new WebSocket(mainTarget.webSocketDebuggerUrl);

ws.on('open', () => {
  ws.send(JSON.stringify({
    id: 1,
    method: 'Runtime.evaluate',
    params: { expression: 'document.title' }
  }));
});
```
