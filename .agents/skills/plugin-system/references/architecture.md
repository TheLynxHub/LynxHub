# Plugin Runtime Architecture

Use this file when you need exact behavior for plugin loading, validation, lifecycle timing, and restart expectations.

## 1. Startup Order (Main Process)

Source: `src/main/index.ts`, `src/main/appLifecycle.ts`, `src/main/ipc/index.ts`.

1. App boot initializes managers via `classHolder.initializeManagers()`.
2. `pluginManager.initPlugins()` runs before IPC listeners start.
3. `extensionManager.onAppReady()` runs immediately after plugin import phase.
4. IPC listeners are registered (`listenToIpcChannels()`), then:
   - `moduleManager.listenForChannels()`
   - `extensionManager.listenForChannels()`
5. On main window `ready-to-show`:
   - `extensionManager.onReadyToShow()`
   - `cardsValidator.checkAndWatch()`

Implication: extension callbacks can be split across three lifecycle phases (`onAppReady`, `listenForChannels`, `onReadyToShow`). Pick the right phase for the action.

## 2. Plugin Folder Validation Rules

Source: `src/main/plugins/index.ts`, `src/main/plugins/constants.ts`.

Validation gates for each folder in app `Plugins` directory:

1. Folder name must not start with `.`.
2. Static metadata must exist for folder id (`staticManager.getPluginMetadataById(folder)`).
3. `scripts` directory must exist.
4. Required entry files must exist based on metadata type:
   - Module:
     - `scripts/main.mjs`
     - `scripts/renderer.mjs`
   - Extension:
     - `scripts/main/mainEntry.cjs`
     - `scripts/renderer/rendererEntry.mjs`

If any check fails, plugin is added to unloaded list with reason.

## 3. Metadata and Compatibility Source

Source: `src/main/managers/statics.ts`, `src/main/plugins/utils.ts`, `src/common/consts/index.ts`.

- Plugin id/url/version mapping comes from statics release assets downloaded via `StaticsManager`:
  - `plugins/plugins_url.json`
  - `plugins/<id>/metadata.json`
  - `plugins/<id>/versioning.json`
- Install/sync resolve target 7z archive download URL from versioning + user stage (`getValidatedUserStage`).
- StaticsManager manages 2-version rotation folders (`v1`, `v2`, etc.) and prunes old versions on app boot.
- Compatibility checks include:
  - Token-validated subscription stage (`public`, `early_access`, `insider`) via `getValidatedUserStage`
  - Platform
  - API range (`moduleApi` or `extensionApi`) against app constants:
    - `MODULE_API_VERSION`
    - `EXTENSION_API_VERSION`

## 4. Install/Uninstall/Sync Behavior

Source: `src/main/plugins/index.ts`, `src/main/managers/statics.ts`, plugin UI in `src/renderer/mainWindow/pages/plugins/*`.

- Install:
  - Resolve plugin id by repository URL / metadata from `StaticsManager`.
  - Download 7z release asset package using `@lynxhub/7zip`.
  - Extract archive into plugin destination folder.
  - Add to installed list.
- Uninstall:
  - Remove plugin directory.
  - Remove sync entry.
  - Remove from installed list.
- Sync:
  - Download latest compatible 7z release package for selected version/stage.
  - Extract into active plugin version directory.
  - Sync list pushed to renderer via IPC (`plugins:on-sync-available`).

Behavior expectation: install/uninstall/sync updates disk and state, but runtime import graph is not hot-reloaded. UI intentionally asks user to restart.

## 5. Module Loading Details

Main process source: `src/main/plugins/modules/index.ts`.

- Dev mode import: `../../../../module/src/main`.
- Production import: `file://<pluginDir>/scripts/main.mjs`.
- Imported default signature: `(utils: MainModuleUtils) => Promise<MainModules[]>`.
- Disabled cards are filtered in main using storage `plugin.disabledCards`.
- IPC hooks from each module are executed later via `methods().mainIpc?.()` in `listenForChannels()`, with retry until app webContents is ready.

Renderer source: `src/renderer/mainWindow/plugins/modules/index.ts`.

- Dev mode import: `@lynx_module/renderer`.
- Production import: `lynxplugin://<id>/scripts/renderer.mjs`.
- Disabled cards are also filtered in renderer using same storage field.
- Renderer keeps multiple parallel indexes (`allCardDataWithPath`, `allCardArguments`, `allCardMethods`, search tokens) that must stay aligned whenever card list logic changes.

## 6. Extension Loading Details

Main process source: `src/main/plugins/extensions/index.ts`, `api.ts`, `types.ts`.

- Dev mode import: `../../../../extension/src/main/lynxExtension`.
- Production import: `file://<pluginDir>/scripts/main/mainEntry.cjs`.
- Required export contract: `initialExtension(lynxApi, utils)`.
- Main extension API is callback-registration based:
  - `listenForChannels`
  - `onAppReady`
  - `onReadyToShow`
  - `trayMenu_AddItem`

Renderer source: `src/renderer/mainWindow/plugins/extensions/index.ts`, `loader.ts`.

- Dev mode import: `@lynx_extension/renderer/Extension`.
- Production import:
  - Build remote URL from plugin address: `<address>/scripts/renderer/rendererEntry.mjs`.
  - Register remote with Module Federation.
  - Load exposed `Extension`.
- Required export contract: `InitialExtensions(lynxAPI, extensionId)`.
- Extension contributions are stored in shared mutable `extensionsData` registry and consumed by core UI.

## 7. Plugin Protocol

Source: `src/main/appLifecycle.ts`.

- Protocol: `lynxplugin://`
- Hostname maps to plugin id directory.
- Path maps to file under `<AppData>/Plugins/<id>/<path>`.
- Used by renderer to import module scripts in production.

## 8. Migration Behavior

Source: `src/main/setup/migration.ts`, `src/main/managers/statics.ts`.

- StaticsManager automatically cleans up legacy git-cloned files (`.git` folders, deprecated git cloned assets).
- Old `Modules` and `Extensions` folders are migrated into the unified 7z-extracted `Plugins` structure.

## 9. Restart-Sensitive Changes

Treat these as restart-required unless you explicitly implement reloader logic:

- plugin install/uninstall/sync
- disabled card toggles
- any change to plugin import path or exported entrypoint
- extension API shape changes that loaded plugins must re-evaluate at bootstrap

