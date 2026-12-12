# Plugin Runtime Architecture

## 1. Startup Sequence (Main Process)

Source: `src/main/index.ts`, `src/main/appLifecycle.ts`, `src/main/ipc/index.ts`.

1. `classHolder.initializeManagers()` creates `ModuleManager`, `ExtensionManager`, `PluginManager`, `StaticsManager`.
2. `classHolder.checkStaticsRequirements()` ensures `StaticsManager` has an active extracted statics version (and pulls latest GitHub Release `.7z` when online, refreshing every 10 minutes).
3. `registerCustomProtocols()` registers `lynxplugin://<id>/<path>` -> `<AppData>/Plugins/<id>/v<activeVersion>/<path>`.
4. `pluginManager.initPlugins()` validates folders, prunes old versions (keeps 2), cleans legacy non-7z files, populates `addresses`, and imports modules + extensions (skipped if `--unload-plugins`).
5. `extensionManager.onAppReady()` runs sequential async extension boot hooks.
6. `listenToIpcChannels()` registers core IPC, then calls `moduleManager.listenForChannels()` and `extensionManager.listenForChannels()`.
7. On main window `ready-to-show`: `extensionManager.onReadyToShow()` and `cardsValidator.checkAndWatch()`.

## 2. Plugin Validation & Versioning (`Plugins/` + `Statics/`)

Source: `src/main/plugins/index.ts`, `src/main/plugins/constants.ts`, `src/main/plugins/utils.ts`, `src/main/managers/statics.ts`.

- **Statics Metadata**: `StaticsManager` serves `plugins/plugins_url.json`, `plugins/<id>/metadata.json`, and `plugins/<id>/versioning.json` from the highest non-broken `Statics/v<N>/` folder (retaining 2 latest versions).
- **Plugin Version Resolution**: `PluginManager.resolveActiveVersion(id)` prefers `storage.plugin.activeVersions[id]` (unless in `brokenVersions[id]`), falling back to highest local `v<semver>` folder; `pruneOldVersions()` keeps up to 2 highest versions.
- **Validation Gates**: Folder name must not start with `.` or contain `_old_`, static metadata must exist, `scripts/` must exist, and required files from `pluginFolders` must exist:
  - Module: `scripts/main.mjs`, `scripts/renderer.mjs`
  - Extension: `scripts/main/mainEntry.cjs`, `scripts/renderer/rendererEntry.mjs`
- **Compatibility Check**: `isVersionCompatible(version, type)` checks `platforms.includes(platform())` and `semver.satisfies(currentApiVersion, requiredRange)` against `MODULE_API_VERSION` / `EXTENSION_API_VERSION`.

## 3. Module Loading (Dev vs Prod)

- **Main (`src/main/plugins/modules/index.ts`)**:
  - Dev: imports `../../../../module/src/main` (caught & skipped cleanly if `module/` is absent).
  - Prod: imports `file://<activeDir>/scripts/main.mjs`.
  - Contract: default export `(utils: MainModuleUtils) => Promise<MainModules[]>`. Filters `plugin.disabledCards` and executes `mainIpc()` once main `webContents` is ready.
- **Renderer (`src/renderer/mainWindow/plugins/modules/index.ts`)**:
  - Dev: imports `@lynx_module/renderer` (`optionalDevPlugins` handles missing folder).
  - Prod: imports `lynxplugin://<id>/scripts/renderer.mjs`.
  - Filters `disabledCards`, replays `cards.duplicated`, and exposes `useAllModules`, `useAllCardDataWithPath`, `useAllCardArguments`, `useAllCardMethods`, `useSearchCards`, `getCardMethod` via `useSyncExternalStore`.

## 4. Extension Loading & Isolation

- **Main (`src/main/plugins/extensions/`)**:
  - Dev: imports `../../../../extension/src/main/lynxExtension` (skipped if absent).
  - Prod: imports `file://<activeDir>/scripts/main/mainEntry.cjs`.
  - Contract: `initialExtension(lynxApi: ExtensionMainApi, utils: MainExtensionUtils)`.
  - `ExtensionMainApi` provides `listenForChannels`, `onAppReady`, `onReadyToShow`, `trayMenu_AddItem`, `ipcEvents` (`mainIpcEventsApi`), `initNodeSentry`.
  - `ExtensionUtils.setStorageManager()` wraps `StorageManager` in a `Proxy` redirecting `getCustomData`/`setCustomData` to SQLite `extension_storage` scoped by `extensionName`.
- **Renderer (`src/renderer/mainWindow/plugins/extensions/`)**:
  - Dev: imports `@lynx_extension/renderer/Extension`.
  - Prod: loads Module Federation remotes from `lynxplugin://<id>/scripts/renderer/rendererEntry.mjs` (`@originjs/vite-plugin-federation`, shared React/Redux/HeroUI).
  - Contract: `InitialExtensions(lynxAPI: ExtensionRendererApi, extensionId: string)`.
  - Populates `extensionsData` (`titleBar`, `statusBar`, `runningAI`, `router`, `navBar`, `replaceModals`, `addModal`, `customizePages`, `cards`, `addReducer`, `addCustomHook`, `replaceBackground`, `replaceMarkdownViewer`) and exposes `events`, `ipcEvents`, `toast`, `i18n`, `modulesData`, `cards.registerToolsCard` (`toolsRegistry.ts`).

## 5. Local Dev Plugin Switcher (`scripts/switchPlugin.ts`)

```bash
npx tsx scripts/switchPlugin.ts --list                    # List built-in plugin repos
npx tsx scripts/switchPlugin.ts --extension -i 1          # Clone Hardware-Monitor into ./extension
npx tsx scripts/switchPlugin.ts --module -i 0             # Clone Local-AI-Collection into ./module
npx tsx scripts/switchPlugin.ts -e https://github.com/... # Clone custom URL into ./extension
```
