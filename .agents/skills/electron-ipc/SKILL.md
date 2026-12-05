---
name: electron-ipc
description: Implement and maintain IPC flows in LynxHub Electron across shared channel constants, main-process handlers, and renderer APIs. Use when adding or changing IPC channels, wiring handle/on/send methods, emitting events to windows, or debugging IPC behavior and listener cleanup.
---

# Electron IPC

## Follow This Workflow

1. Define or update channels in `src/common/consts/ipcChannels/<domain>.ts`.
2. Add main-process listeners/handlers in `src/main/ipc/<domain>.ts` using `src/main/ipc/ipcWrapper.ts`.
3. Register the main listener in `src/main/ipc/index.ts`.
4. Expose matching renderer calls in `src/renderer/shared/ipc/<domain>.ts`.
5. Add or update shared payload types in `src/common/types/ipc.ts` when payloads are non-trivial.
6. In React, always clean up listeners returned by `lynxIpc.on(...)`.

## Use The Correct Direction

- Renderer -> Main command (no response):
  - Renderer: `lynxIpc.send(...)`
  - Main: `lynxIpc.on(...)`
- Renderer -> Main request (response):
  - Renderer: `lynxIpc.invoke<T>(...)`
  - Main: `lynxIpc.handle(...)`
- Main -> Renderer event:
  - Main: `sendToMain(...)`, `sendToContextMenu(...)`, or `sendToLinkPreview(...)`
  - Renderer: `lynxIpc.on(...)`

## Respect LynxHub File Structure

- Main wrappers:
  - `src/main/ipc/ipcWrapper.ts`
  - `src/main/ipc/sender.ts`
- Renderer wrapper:
  - `src/renderer/shared/ipc/lynxIpc.ts`
- Common naming mismatch to remember:
  - `src/main/ipc/filesIpc.ts` pairs with `src/renderer/shared/ipc/files.ts`
  - `src/main/ipc/gitIpc.ts` pairs with `src/renderer/shared/ipc/git.ts`

## Minimal Template

```typescript
// src/common/consts/ipcChannels/myFeature.ts
export const myFeatureChannels = {
  runTask: 'myFeature:runTask',
  getTask: 'myFeature:getTask',
  onTaskUpdate: 'myFeature:onTaskUpdate',
} as const;
```

```typescript
// src/main/ipc/myFeature.ts
import {myFeatureChannels} from '@lynx_common/consts/ipcChannels/myFeature';
import {MainHT} from '@lynx_common/types/ipc';

import lynxIpc from './ipcWrapper';
import {sendToMain} from './sender';

type RunTaskInput = {id: string};
type Task = {id: string; status: string};
type TaskUpdate = {id: string; progress: number};

export default function listenMyFeature() {
  myFeatureIpc.on.runTask(input => runTask(input));
  myFeatureIpc.handle.getTask(id => getTask(id));
}

const myFeatureIpc = {
  send: {
    onTaskUpdate: (payload: TaskUpdate) => sendToMain(myFeatureChannels.onTaskUpdate, payload),
  },
  on: {
    runTask: (callback: (input: RunTaskInput) => void) => lynxIpc.on(myFeatureChannels.runTask, callback),
  },
  handle: {
    getTask: (callback: (id: string) => MainHT<Task>) => lynxIpc.handle(myFeatureChannels.getTask, callback),
  },
};

function runTask(_: RunTaskInput): void {}
function getTask(id: string): Task {
  return {id, status: 'queued'};
}
```

```typescript
// src/renderer/shared/ipc/myFeature.ts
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

## Register Main Listener

Add `listenMyFeature()` to `src/main/ipc/index.ts` inside `listenToIpcChannels()`.

## Error And Lifecycle Rules

- Throw from main `handle` callbacks; catch at renderer call sites.
- Avoid long synchronous work inside main IPC callbacks.
- Always call unsubscribe functions returned by renderer `on` listeners.
- Keep channel names and payload contracts backward-compatible.

## Debug Checklist

1. Confirm channel constant exists in `src/common/consts/ipcChannels`.
2. Confirm main listener is wired and registered in `src/main/ipc/index.ts`.
3. Confirm renderer uses `send` vs `invoke` correctly.
4. Confirm events are sent to the correct target (`sendToMain`, `sendToContextMenu`, `sendToLinkPreview`).
5. Confirm React listener cleanup runs on unmount.
