---
name: plugin-system
description: Work safely on LynxHub plugin architecture (modules and extensions), including PluginManager validation, StaticsManager 7z release downloads with 2-version rotation, optional dev loading (scripts/switchPlugin.ts), InstallStepper, and module/extension API contracts. Use when changing `src/main/plugins/**`, `src/main/managers/statics.ts`, `src/renderer/mainWindow/plugins/**`, `src/common/types/plugins/**`, or `extension/**` / `module/**` APIs.
---

# Plugin System (Modules & Extensions)

## Mental Model

LynxHub supports two plugin types:
- **Modules**: Provide AI app cards (`CardData`), install/update steppers, arguments, and main-process commands (e.g., `Local-AI-Collection`).
- **Extensions**: Inject UI slots, pages, hooks, Redux reducers, tray items, tools cards, and IPC event observers (e.g., `Hardware-Monitor`, `Python-Toolkit`, `Custom-Actions`, `Skills-Toolkit`, `AI-News`).

## Core Invariants

1. **Compatibility = Platform + API Semver Only**: There is NO user-tier or stage gating (`early_access` / `insider` were removed). `isVersionCompatible` (`src/main/plugins/utils.ts`) checks only `platforms` and `engines` (`MODULE_API_VERSION` / `EXTENSION_API_VERSION` from `package.json`).
2. **Entrypoints**: Never change plugin entry paths without updating `pluginFolders` (`src/main/plugins/constants.ts`) and plugin build configs:
   - Module: `scripts/main.mjs` & `scripts/renderer.mjs`
   - Extension: `scripts/main/mainEntry.cjs` & `scripts/renderer/rendererEntry.mjs`
3. **7z Distribution & 2-Version Rotation**: Both `StaticsManager` and `PluginManager` download `.7z` release assets (`@lynxhub/7zip`) into versioned subfolders (`v1`, `v2`, ... / `v<version>`) and prune older folders down to the latest 2 versions.
4. **Optional Dev Plugins**: `electron.vite.config.ts` (`optionalDevPlugins`) and main/renderer loaders work cleanly whether `module/` or `extension/` exists locally or not. Use `npx tsx scripts/switchPlugin.ts` to clone/switch a local dev plugin.
5. **CLI Flag**: `--unload-plugins` disables loading all installed plugins on startup (`classHolder.cliArgs.unloadPlugins`).
6. **Restart Expectation**: Installing, uninstalling, syncing, or toggling `disabledCards` updates disk/DB and prompts restart (`RestartModal`) rather than hot-swapping loaded ESM/Federation graphs.

## Workflow

1. Identify scope:
   - Lifecycle, validation, `StaticsManager`, dev/prod loading, storage Proxy: read [references/architecture.md](references/architecture.md).
   - Adding/changing module, extension, stepper, or plugin IPC APIs: read [references/api-change-checklists.md](references/api-change-checklists.md).
2. Keep `src/common/types/plugins/*` as the source of truth, then update main and renderer implementations in one pass.
3. Validate:
   - `npm run validate` (and `npm run validate:ext` / `npm run validate:module` if `extension/` or `module/` changed).
   - Build outputs if testing production packaging: `npm run build:extension`, `npm run build:module`.

## References

- Runtime architecture & lifecycles: [references/architecture.md](references/architecture.md)
- API & contract change checklists: [references/api-change-checklists.md](references/api-change-checklists.md)
