# API Change Checklists (Extensions and Modules)

Use these checklists when adding or changing APIs so plugin runtime contracts stay consistent.

## A) Add/Change Extension Main API

Goal: change methods available in `initialExtension(lynxApi, utils)` for extension main code.

Required edits:

1. Update contract type:
   - `src/main/plugins/extensions/types.ts` (`ExtensionMainApi`, callback type aliases if needed).
2. Update API implementation:
   - `src/main/plugins/extensions/api.ts`:
     - add callback storage (if callback-based),
     - expose method in `publicApi`,
     - implement invocation method if lifecycle callback.
3. Wire lifecycle trigger if this is a new lifecycle event:
   - invoke from the correct startup/runtime event in main process.
4. Keep compatibility intent explicit:
   - additive changes are safest,
   - if breaking, plan API version bump and statics engine range updates.

Smoke checks:

- `npm run typecheck:node`
- Confirm existing extension main entry still loads:
  - `extension/src/main/lynxExtension.ts`

## B) Add/Change Extension Renderer API

Goal: change methods available in `InitialExtensions(lynxAPI, extensionId)`.

Required edits:

1. Update renderer contract:
   - `src/common/types/plugins/extensions/api.ts`
   - if data shape changes, update `src/common/types/plugins/extensions/index.ts`.
2. Update runtime implementation:
   - `src/renderer/mainWindow/plugins/extensions/loader.ts`:
     - add default state slot in `extensionsData`,
     - add concrete method implementation in `extensionRendererApi`.
3. Connect injection point to UI consumer:
   - update target layout/page/component to read new slot.
4. Keep extension behavior resilient:
   - no extension loaded should still render correctly.

Smoke checks:

- `npm run typecheck:web`
- Start app and verify:
  - base UI works without extension
  - extension contribution is applied when extension loads

## C) Add/Change Module Main Utilities (`MainModuleUtils`)

Goal: expose a new utility to module main functions.

Required edits:

1. Update contract:
   - `src/common/types/plugins/modules.ts` (`MainModuleUtils`).
2. Provide implementation:
   - `src/main/plugins/modules/index.ts` -> `getUtils()`.
3. Ensure implementation is safe in both portable and non-portable paths if path-dependent.
4. If utility wraps IPC or storage, keep existing wrappers/patterns.

Smoke checks:

- `npm run typecheck`
- Validate at least one module main method can call utility in dev source (`module/src/main.ts` path).

## D) Add/Change Module Card Methods (`CardRendererMethods` / `CardMainMethods`)

Goal: change module per-card method contracts.

Required edits:

1. Update shared type:
   - `src/common/types/plugins/modules.ts`.
2. Update call sites where method is consumed:
   - main side consumers in `src/main/plugins/modules/index.ts`,
   - renderer side consumers in `src/renderer/mainWindow/plugins/modules/index.ts`,
   - any modal/page using `getCardMethod(...)`.
3. Preserve optionality unless all existing cards can satisfy the new method.

Smoke checks:

- `npm run typecheck`
- Verify core flows for a few cards:
  - install/update modal opens
  - run commands still resolve

## E) Add/Change Installation Stepper API (`InstallationStepper`)

Goal: add capability used by module renderer installers/updaters.

Required edits:

1. Contract update:
   - `src/common/types/plugins/modules.ts` (`InstallationStepper`).
2. Runtime implementation:
   - `src/renderer/mainWindow/components/modals/card/InstallModal/Stepper.ts`.
3. Hook wiring and resolver flow:
   - `src/renderer/mainWindow/components/modals/card/InstallModal/Hooks.tsx`.
4. UI support:
   - if new body mode/state is needed, update install modal body/footer/type state.

Smoke checks:

- `npm run typecheck:web`
- run one stepper-based install flow and ensure:
  - step transitions work,
  - promises resolve,
  - no stuck modal state.

## F) Add/Change Plugin IPC (plugins/modules domains)

Goal: add IPC commands/events for plugin features.

Required edits:

1. Add channel constants:
   - `src/common/consts/ipcChannels/plugins.ts` or `module.ts`.
2. Main side:
   - `src/main/ipc/plugins/plugins.ts` or `src/main/ipc/plugins/modules.ts`.
3. Renderer wrapper:
   - `src/renderer/shared/ipc/plugins/index.ts` or `module.ts`.
4. If sending events main -> renderer, ensure listener cleanup in React hooks.

Smoke checks:

- `npm run typecheck`
- perform one round-trip invoke/send and verify payload shape.

## G) Compatibility and Versioning Rules

Source of truth:

- app API versions: `src/common/consts/index.ts` (`MODULE_API_VERSION`, `EXTENSION_API_VERSION`).
- statics compatibility evaluation: `src/main/plugins/utils.ts` (`isVersionCompatible`).

Rules:

1. Additive API changes usually do not require version bump if old plugins continue to run.
2. Breaking contract changes should be paired with version policy updates.
3. Plugin install/sync resolution depends on statics metadata and URL mapping; unknown URLs cannot install.

## H) Final Safety Pass Before Merge

Run:

```bash
npm run typecheck
```

Then manually verify:

1. App boot with no plugin regression.
2. Plugin page can list/install/uninstall/sync.
3. Module cards still load on renderer and main.
4. Extension hooks/pages still inject correctly.
5. Any changed API is exercised at least once.
