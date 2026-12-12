# Plugin API Change Checklists

## A) Extension Main API (`initialExtension(lynxApi, utils)`)

1. Update contract in `src/main/plugins/extensions/types.ts` (`ExtensionMainApi`, `ExtensionCallbacks`, or `MainExtensionUtils`).
2. Implement registration/invocation in `src/main/plugins/extensions/api.ts` (or utility in `utils.ts`).
3. If adding a lifecycle phase, invoke it at the matching point in `src/main/index.ts`, `appLifecycle.ts`, or `ipc/index.ts`.
4. Validate: `npm run validate:node` (and `npm run validate:ext` if `extension/` is checked out).

## B) Extension Renderer API (`InitialExtensions(lynxAPI, extensionId)`)

1. Update `ExtensionRendererApi` / `ExtensionData_Renderer` in `src/renderer/mainWindow/plugins/extensions/types/api.ts` and `index.ts` (and `events.ts` if adding an event).
2. Add slot default in `extensionsData` and implement method on `extensionRendererApi` in `src/renderer/mainWindow/plugins/extensions/loader.ts`.
3. Consume the slot safely in target component/layout (always keep graceful default UI when no extension registers anything).
4. Validate: `npm run validate:web`.

## C) Module Main Utilities (`MainModuleUtils`)

1. Update `MainModuleUtils` in `src/common/types/plugins/modules.ts`.
2. Implement on `getUtils(moduleName)` in `src/main/plugins/modules/index.ts` (keep paths portable-safe).
3. Validate: `npm run validate`.

## D) Module Card Methods (`CardRendererMethods` / `CardMainMethods`)

1. Update `src/common/types/plugins/modules.ts` (keep new methods optional unless all modules guarantee them).
2. Update consumers: `src/main/plugins/modules/index.ts` and renderer `getCardMethod(...)` callers.
3. Validate: `npm run validate` (and `npm run validate:module` if `module/` is present).

## E) Installation Stepper (`InstallationStepper`)

1. Update `InstallationStepper` in `src/common/types/plugins/modules.ts`.
2. Implement in `InstallStepper` (`src/renderer/mainWindow/components/card/menu/update/installModal/Stepper.ts`).
3. Update store/hooks/layout under `installModal/` (`store.ts`, `Hooks.tsx`, `layout/Body.tsx`, `layout/Footer.tsx`).
4. Validate: `npm run validate:web` and run an install/update stepper flow end-to-end.

## F) Plugin IPC (`plugins` / `module` domains)

1. Add channels in `src/common/consts/ipcChannels/plugins.ts` or `module.ts`.
2. Add handlers in `src/main/ipc/plugins/plugins.ts` or `modules.ts`.
3. Add wrappers in `src/renderer/shared/ipc/plugins/index.ts` or `module.ts`.
4. Validate: `npm run validate`.

## G) API Versioning Policy

- App versions live in `package.json` `appDetails` (`moduleApiVersion`, `extensionApiVersion`), re-exported via `src/common/consts/index.ts`.
- Additive optional APIs do not require version bumps.
- Breaking changes require bumping `moduleApiVersion` / `extensionApiVersion` in `package.json` and updating `Statics` plugin `versioning.json` `engines` ranges.
