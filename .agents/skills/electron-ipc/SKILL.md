---
name: electron-ipc
description: Implement and maintain IPC flows in LynxHub Electron across shared channel constants, main-process handlers, and renderer APIs. Use when adding or changing IPC channels, wiring handle/on/send methods, emitting events to windows, or debugging IPC behavior and listener cleanup.
---

# Electron IPC

## 5-Step Workflow

1. Define channels in `src/common/consts/ipcChannels/<domain>.ts` (`as const`).
2. Add payload/return types in `src/common/types/ipc.ts` (use `MainHT<T>` = `Promise<T> | T` for `handle` callbacks) or domain types in `src/common/types/*`.
3. Implement main listeners/handlers in `src/main/ipc/<domain>.ts` using `lynxIpc` (`src/main/ipc/ipcWrapper.ts`) and senders (`src/main/ipc/sender.ts`).
4. Register `listen<Domain>()` inside `listenToIpcChannels()` in `src/main/ipc/index.ts`.
5. Expose typed wrappers in `src/renderer/shared/ipc/<domain>.ts` using `lynxIpc` (`src/renderer/shared/ipc/lynxIpc.ts`). Never use raw `window.electron.ipcRenderer` in components.

## Direction Cheat Sheet

| Flow | Renderer (`@lynx_shared/ipc/lynxIpc`) | Main (`@lynx_main/ipc/ipcWrapper` / `sender`) |
| --- | --- | --- |
| Renderer -> Main (fire-and-forget) | `lynxIpc.send(ch, ...args)` | `lynxIpc.on(ch, (...args) => ...)` |
| Renderer -> Main (request/response) | `lynxIpc.invoke<T>(ch, ...args)` | `lynxIpc.handle(ch, (...args) => T \| Promise<T>)` |
| Renderer -> Main (sync dialog only) | `lynxIpc.sendSync<T>(ch, ...args)` | `lynxIpc.onEvent(ch, (event, ...args) => { event.returnValue = ... })` |
| Main -> Window (push event) | `lynxIpc.on(ch, cb)` or `lynxIpc.once(ch, cb)` | `sendToMain(ch, ...args)` / `sendToContextMenu` / `sendToLinkPreview` / `sendToBookmarkTooltip` / `sendToQuickWeb` / `sendToShareScreen` |

## Built-In Behaviors & Gotchas

- **Automatic Extension Hooks**: Both `src/main/ipc/ipcWrapper.ts` and `src/renderer/shared/ipc/lynxIpc.ts` emit `before`/`after` events via `ipcEvents.ts` so extensions can observe IPC traffic (`ipcEvents.on` / `onChannel`) without monkey-patching. Always use `lynxIpc` instead of `ipcMain` / `window.electron.ipcRenderer` directly.
- **`handle` Auto-Replacement**: `lynxIpc.handle` calls `ipcMain.removeHandler(channel)` before registering, making re-registration safe across window reloads or macOS `activate`.
- **`createSender` Lazy Wait**: All `sendTo*` helpers in `src/main/ipc/sender.ts` call `classHolder.waitForClass(managerKey)` if a target manager isn't ready yet.
- **File Naming Mismatches**:
  - `src/main/ipc/filesIpc.ts` <-> `src/renderer/shared/ipc/files.ts`
  - `src/main/ipc/gitIpc.ts` <-> `src/renderer/shared/ipc/git.ts`
- **PTY Shared Channel**: `ptyChannels.customProcess` and `ptyChannels.emptyProcess` intentionally share `'pty-custom-process'`.

## Minimal Template

```typescript
// 1. src/common/consts/ipcChannels/myFeature.ts
export const myFeatureChannels = {
  runTask: 'myFeature:runTask',
  getTask: 'myFeature:getTask',
  onTaskUpdate: 'myFeature:onTaskUpdate',
} as const;
```

```typescript
// 2. src/main/ipc/myFeature.ts
import {myFeatureChannels} from '@lynx_common/consts/ipcChannels/myFeature';
import {MainHT} from '@lynx_common/types/ipc';

import lynxIpc from './ipcWrapper';
import {sendToMain} from './sender';

export default function listenMyFeature() {
  myFeatureIpc.on.runTask(input => runTask(input));
  myFeatureIpc.handle.getTask(id => getTask(id));
}

export const myFeatureIpc = {
  send: {
    onTaskUpdate: (payload: {id: string; progress: number}) => sendToMain(myFeatureChannels.onTaskUpdate, payload),
  },
  on: {
    runTask: (callback: (input: {id: string}) => void) => lynxIpc.on(myFeatureChannels.runTask, callback),
  },
  handle: {
    getTask: (callback: (id: string) => MainHT<{id: string; status: string}>) =>
      lynxIpc.handle(myFeatureChannels.getTask, callback),
  },
};

function runTask(_: {id: string}): void {}
function getTask(id: string) {
  return {id, status: 'queued'};
}
```

```typescript
// 3. src/renderer/shared/ipc/myFeature.ts
import {myFeatureChannels} from '@lynx_common/consts/ipcChannels/myFeature';

import lynxIpc from './lynxIpc';

const myFeatureIpc = {
  runTask: (input: {id: string}) => lynxIpc.send(myFeatureChannels.runTask, input),
  getTask: (id: string) => lynxIpc.invoke<{id: string; status: string}>(myFeatureChannels.getTask, id),
  onTaskUpdate: (callback: (payload: {id: string; progress: number}) => void) =>
    lynxIpc.on(myFeatureChannels.onTaskUpdate, callback),
};

export default myFeatureIpc;
```

## Error, Cleanup & Debug Rules

- Throw/reject from main `handle` callbacks; handle errors at renderer call sites.
- Never block main IPC listeners with heavy synchronous work.
- Always return the unsubscribe callback from `lynxIpc.on(...)` inside React `useEffect` cleanup.
- **Debug checklist**:
  1. Channel exists in `src/common/consts/ipcChannels/*`.
  2. `listen<Domain>()` is invoked in `src/main/ipc/index.ts`.
  3. `send`/`on` vs `invoke`/`handle` match on both sides.
  4. Push target matches window (`sendToMain`, `sendToContextMenu`, `sendToQuickWeb`, etc.).
  5. Run `npm run validate` after cross-process IPC edits and restart Electron before testing main changes.
