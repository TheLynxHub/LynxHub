# LynxHub Main Process (`src/main`)

The Electron backend runtime for LynxHub. It owns application lifecycle, OS integrations, `BrowserWindow`/`WebContentsView` orchestration, SQLite storage, plugin loading, PTY terminals, embedded browser views, custom protocols, and IPC servers.

## Folder Map

| Path                 | Ownership                                                                                                                                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`           | Process env sanitization, dev CDP port (`9333`), single-instance lock & `lynxhub://` deep links, startup orchestration, `before-quit` cleanup                                                                                                                                                                 |
| `appLifecycle.ts`    | Pre-ready switches (`hardwareAcceleration`, performance flags, privileged schemes), Sentry init, custom protocol handlers, `handleAppReadyToShow`, tray/login-item setup                                                                                                                                      |
| `cli/`               | CLI flag parser (`--unload-plugins`, `--log-metrics`)                                                                                                                                                                                                                                                         |
| `mainWindow/`        | Main `BrowserWindow` creation, bounds/state persistence, session snapshot save on close, hotkeys                                                                                                                                                                                                              |
| `childWindows/`      | Unified overlay host (`childWindowManager.ts` + `contextMenu.ts`, `bookmarkTooltip.ts`, `linkPreview.ts`, `shareScreen.ts`), standalone windows (`loading.ts`, `toast.ts`, `quickWeb.ts`), `browserDownloadManager.ts`                                                                                        |
| `browserExtensions/` | Chrome & Microsoft Edge browser extensions runtime: `BrowserExtensionManager` (`index.ts`), Chrome API bridge (`apiBridge.ts`), `ExtensionPopupManager` (`popupManager.ts`), CRX2/CRX3 parser (`crxParser.ts`), store/file/unpacked installer (`crxInstaller.ts`), manifest & i18n utils (`manifestUtils.ts`) |
| `managers/`          | Central DI container (`classHolder.ts`) plus core service managers                                                                                                                                                                                                                                            |
| `ipc/`               | `ipcWrapper.ts`, `ipcEvents.ts` (extension hooks), `sender.ts`, `methods/` (`pty`, `volume`, `repository`, `windowUtils`, `downloader`, `cardExtensions`, `platform`), and domain listeners                                                                                                                   |
| `storage/`           | `better-sqlite3` + Drizzle ORM (`db.ts`, `db.dev.ts`, `db.prod.ts`, `schema/`, `index.ts`, `migrations.ts`, `storageOperations.ts`)                                                                                                                                                                           |
| `plugins/`           | `PluginManager` (`index.ts`), `ModuleManager` (`modules/`), `ExtensionManager` (`extensions/`), `cardsValidator.ts`, `sentry.ts`                                                                                                                                                                              |
| `git/`               | `simple-git` operations and progress/listener forwarding                                                                                                                                                                                                                                                      |
| `monitoring/`        | Website OAuth/deep-link token auth (`auth.ts`, `token.ts` via `safeStorage`), Sentry error forwarding (`sentry.ts`)                                                                                                                                                                                           |
| `terminal/scripts/`  | Shell integration scripts (`shellIntegration.ps1`, `shellIntegration.zsh`, `shellIntegration-bash.sh`)                                                                                                                                                                                                        |
| `setup/`             | Legacy plugin directory migration UI (`migration.ts`)                                                                                                                                                                                                                                                         |
| `utils/`             | Filesystem helpers, folder size calculation, action breadcrumbs logger (`actionLogger.ts`), `processMetrics.ts`                                                                                                                                                                                               |

## Startup Flow (`src/main/index.ts`)

1. Sanitize `process.env` null bytes and in dev append `--remote-debugging-port=9333`.
2. Acquire single-instance lock (`lynxhub://` deep links route to `handleDeepLink`) and parse CLI flags (`parseCliArgs()`).
3. Run `configureAppBeforeReady()`:
   - Disable hardware acceleration if disabled in storage; apply `performance` Chromium/V8 switches.
   - Register privileged schemes: `lynxplugin://`, `lynxcache://`, `lynxlocal://`.
   - Initialize Sentry in production when `collectErrors` is enabled.
4. Create `LoadingWindow` immediately; on `app.whenReady()`, run `PluginMigrate` if `plugin.migrated` is false, otherwise start `LoadingWindow` and run `initializeLynxHub()`:
   - Fix PATH (`fix-path`), verify app directories (`checkAppDirectories`), clean leftover temp folders.
   - Decrypt browser history/favorites/favicons (`storageManager.decryptBrowserData()`) and init action logger (`initSession()`).
   - Detect unclean exit (`!isCleanExit()`) -> copy `'current'` snapshot to `'crashed'`, then `markCleanExit(false)`.
   - `classHolder.initializeManagers()` -> `checkStaticsRequirements()` -> `registerCustomProtocols()`.
   - Load plugins (`pluginManager.initPlugins()`) and trigger `extensionManager.onAppReady()`.
   - Initialize Chrome/Edge browser extensions (`browserExtensionManager.init()`), registering `src/preload/chromeExtension.ts` (`out/preload/chromeExtension.cjs`) for `frame` and `service-worker` contexts before loading enabled extensions.
   - Register IPC (`listenToIpcChannels()`, including `ipc/browserExtensions.ts`), `Auth()`, `appManager.startApp()`, and `checkForUpdate()`.
   - On `ready-to-show`: close `LoadingWindow` and run `handleAppReadyToShow()` (`extensionManager.onReadyToShow()`, taskbar/tray, startup window state, `cardsValidator.checkAndWatch()`, `ShareScreenManager`).

## `ClassHolder` & Core Managers (`managers/`)

`classHolder` (`managers/classHolder.ts`) holds eager services (`storageManager`, `cliArgs`, online polling) and initialized managers (`appManager`, `moduleManager`, `extensionManager`, `pluginManager`, `staticManager`, `trayManager`, `cardsValidator`, `childWindowManager`, `contextMenuManager`, `linkPreviewManager`, `bookmarkTooltipManager`, `quickWindowManager`, `browserExtensionManager`, `localizationManager`, plus runtime-attached `browserManager`, `browserDownloadManager`, `shareScreenManager`, `toastWindow`).

Use `await classHolder.waitForClass('<name>')` whenever initialization order is not guaranteed.

## Child Windows & Overlays (`childWindows/`)

- **`ChildWindowManager`** (`childWindowManager.ts`): Preloads a single offscreen `WebContentsView` (`contextMenu.html`) on `mainWindow` and unloads its React layout on hide. Serves `contextMenu`, `bookmarkTooltip`, `linkPreview`, and non-Linux `shareScreen`.
- **`QuickWindowManager`** (`quickWeb.ts`): Standalone floating `BrowserWindow` (`quickWeb.html`) with global hotkey toggle, view pooling (`viewsPool`), preload support, and `default` or `isolated` session partition.
- **`LoadingWindow`** (`loading.ts`) & **`ShowToastWindow`** (`toast.ts`): Standalone `BrowserWindow`s (`loading.html`, `toast.html`).
- **`BrowserDownloadManager`** (`browserDownloadManager.ts`): Tracks `will-download` items and feeds the downloads layout inside the unified overlay.

## IPC Pattern (`ipc/`)

All channels come from `src/common/consts/ipcChannels/<domain>.ts` and must be registered in `src/main/ipc/index.ts` inside `listenToIpcChannels()`.

- Use `lynxIpc` (`ipc/ipcWrapper.ts`) for `on`, `once`, `onEvent`, `handle`, `removeHandler` — it automatically emits `before`/`after` events to `ipcEvents.ts` for extensions.
- Use `sendToMain`, `sendToContextMenu`, `sendToLinkPreview`, `sendToBookmarkTooltip`, `sendToQuickWeb`, or `sendToShareScreen` from `ipc/sender.ts` to push events to windows.

## Storage & Plugins

- **Storage (`storage/`)**: SQLite (`LynxHub.db` / `LynxHub-Dev.db` in WAL mode) via `better-sqlite3` and Drizzle ORM (`storage/schema/index.ts`, 20 tables, schema v2.5). `SqliteStorageManager` handles encrypted browser rows, bookmarks, `browser_extensions` records + `browser.extensions` settings, session snapshots, and per-plugin key-value storage (`extension_storage`, `module_storage`).
- **Plugins (`plugins/`)**: Downloads 7z plugin archives and `Statics` releases with 2-version rotation (`v1`, `v2`). Compatibility checks `platforms` and semver `engines` (`MODULE_API_VERSION`, `EXTENSION_API_VERSION`). Dev mode loads local `module/` and `extension/` when present and skips gracefully when absent.

## Common Workflows & Validation

- **Add IPC feature**: Add constant in `src/common/consts/ipcChannels/` -> types in `src/common/types/` -> main handler in `src/main/ipc/` + register in `src/main/ipc/index.ts` -> wrapper in `src/renderer/shared/ipc/`.
- **Add manager**: Create under `src/main/managers/` -> add property/getter/setter + `initializeManagers()` entry in `classHolder.ts`.
- **Add standalone child window**: Create controller under `src/main/childWindows/` -> add HTML + renderer entry under `src/renderer/` -> register Rollup input in `electron.vite.config.ts` -> include in `notifyAllWindowsDarkMode` (`ipc/application.ts`) and `broadcastLanguageChange` (`managers/localization.ts`).

```bash
npm run validate:node   # Prettier + ESLint + TypeScript check for main/node
```

> Changes under `src/main/**` or `src/preload/**` require restarting Electron before testing.
