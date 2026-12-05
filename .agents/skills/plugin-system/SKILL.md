---
name: plugin-system
description: Work safely on LynxHub plugin architecture (modules and extensions), including loader behavior, validation rules, 7z release asset downloading via StaticsManager, 2-version rotation, stage authorization, lifecycle callbacks, and API surface changes. Use when adding or changing module/extension APIs, plugin IPC, plugin install/sync logic, entrypoints, or compatibility behavior so changes do not break runtime loading.
---

# Plugin System

Follow this skill whenever a task touches modules, extensions, plugin loading, plugin validation, or plugin API contracts.

## Follow This Workflow

1. Classify the change before editing:
   - Loader/validation/lifecycle/statics behavior: read `references/architecture.md`.
   - API contract changes (extension/module/stepper/IPC): read `references/api-change-checklists.md`.
2. Trace end-to-end flow first:
   - Contract type definition (`src/common/types/plugins/*`).
   - Main implementation (`src/main/plugins/*`, `src/main/ipc/plugins/*`, `src/main/managers/statics.ts`).
   - Renderer implementation (`src/renderer/mainWindow/plugins/*`, `src/renderer/shared/ipc/plugins/*`).
   - Dev plugin sources (`module/*`, `extension/*`) when relevant.
3. Apply minimal changes to every required layer in one pass.
4. Validate compile and integration behavior:
   - `npm run typecheck`
   - Add targeted smoke checks from `references/api-change-checklists.md`.
5. Call out restart requirements when behavior cannot hot-apply.

## Enforce These Invariants

- Never change plugin entrypoint paths without updating `src/main/plugins/constants.ts` and all build outputs that produce those files.
- Plugin static assets and archives are downloaded as 7z releases (`@lynxhub/7zip`) via `StaticsManager` and kept in a 2-version rotated folder structure (`v1`, `v2`, etc.).
- Stage-based access (`public`, `early_access`, `insider`) is verified using `getValidatedUserStage` and authorization tokens.
- Keep shared contracts in `src/common/types/plugins/*` as the source of truth for module/extension APIs.
- Keep plugin IPC channels in `src/common/consts/ipcChannels/*` and wrappers on both main and renderer sides.
- Preserve dev and production loading paths:
  - Modules: dev alias import vs `lynxplugin://.../scripts/renderer.mjs`.
  - Extensions: dev alias import vs Module Federation remote `.../scripts/renderer/rendererEntry.mjs`.
- Do not assume plugin install/uninstall/sync hot-reloads runtime state. Existing UX expects restart prompts.

## High-Risk Areas

- `src/main/managers/statics.ts`: StaticsManager 7z asset downloading, 2-version management, startup cleanup.
- `src/main/plugins/index.ts`: plugin folder validation, install/sync, import dispatch.
- `src/main/plugins/modules/index.ts`: module main import and method wiring.
- `src/main/plugins/extensions/*`: extension main API callbacks and lifecycle execution.
- `src/renderer/mainWindow/plugins/modules/index.ts`: module renderer aggregation and card indexes.
- `src/renderer/mainWindow/plugins/extensions/loader.ts`: renderer extension API registry and injection points.
- `src/common/types/plugins/modules.ts`: module contracts (card methods, stepper, utils).
- `src/common/types/plugins/extensions/api.ts`: renderer extension API contract.

## Do Not Skip

- If you add a new API method, update both type and concrete implementation.
- If you add a new lifecycle callback, wire its invocation site in runtime lifecycle flow.
- If you add a new plugin IPC call, add channel constant + main handler + renderer wrapper.
- If compatibility expectations change, update versioning expectations and document migration impact.

## References

- Runtime load/validate/lifecycle map: `references/architecture.md`
- Contract/API change playbooks: `references/api-change-checklists.md`

