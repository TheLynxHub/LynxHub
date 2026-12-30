# LynxHub Shared Contracts (`src/common`)

Cross-runtime contracts shared between `src/main`, `src/renderer`, `src/preload`, and external plugin modules/extensions. If a channel, type, or pure helper crosses process boundaries, define it here first.

## Directory Map

| Path                                                                                    | Purpose                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `consts/index.ts`                                                                       | App metadata (`APP_NAME`, `APP_VERSION`, `APP_BUILD_NUMBER`), API versions (`MODULE_API_VERSION`, `EXTENSION_API_VERSION`), folder names (incl. `BROWSER_EXTENSIONS_FOLDER_NAME`), `PageID`, `PageTitles`, URLs                                                      |
| `consts/hotkeys.ts`                                                                     | `Get_Default_Hotkeys()` defaults and metadata                                                                                                                                                                                                                        |
| `consts/ipcChannels/*.ts`                                                               | Canonical IPC channel string constants grouped by domain (24 domain files, incl. `browserExtensions.ts`)                                                                                                                                                             |
| `types/index.ts`                                                                        | Core models (`TabInfo`, `TabContextMenuPayload`, `ToastWindowMessageType`, `DiscordData`, etc.)                                                                                                                                                                      |
| `types/ipc.ts`                                                                          | Cross-process IPC payload/response types (`MainHT<T>`, `FavIcons`, `ProcessMetricsReport`, `ExtensionsData`, etc.)                                                                                                                                                   |
| `types/storage.ts`                                                                      | Source of truth for persisted storage shape (`AppStorageData` + section types)                                                                                                                                                                                       |
| `types/session.ts`                                                                      | `SessionSnapshot`, `SavedTab`, `SavedRunningCard`, `SessionRestoreConfig`, `SessionCrashStatus`                                                                                                                                                                      |
| `types/bookmarks.ts`                                                                    | `BookmarkNode`, `BookmarkItem`, `BookmarkFolder`, `CreateBookmarkInput`, `UpdateBookmarkInput`                                                                                                                                                                       |
| `types/browserExtensions.ts`                                                            | Chrome & Edge browser extension contracts (`BrowserExtensionRecord`, `BrowserExtensionInfo`, `BrowserExtensionActionState`, `BrowserExtensionContextMenuItem`, `BrowserExtensionStorageSnapshot`, `BrowserExtensionsSettings`, `BrowserExtensionStorePreview`, etc.) |
| `types/cli.ts`                                                                          | `AppCliOptions` (`unloadPlugins`, `logMetrics`, `rawArgs`)                                                                                                                                                                                                           |
| `types/localization.ts`                                                                 | `LanguageManifest`, `LanguagePack`, `TranslationDictionary`, `LanguageDirection`                                                                                                                                                                                     |
| `types/git.ts`, `fileSystem.ts`, `downloadManager.ts`, `shareScreen.ts`, `ipcEvents.ts` | Domain-specific shared interfaces                                                                                                                                                                                                                                    |
| `types/plugins/`                                                                        | External plugin contracts (`index.ts` for metadata/versioning/sync; `modules.ts` for `CardData`, `CardRendererMethods`, `MainModules`, `InstallationStepper`, `MainModuleUtils`)                                                                                     |
| `utils/`                                                                                | Runtime-safe helpers (`arrays.ts`, `env.ts`, `fileUtils.ts`, `formatting.ts`, `platform.ts`, `plugins.ts`, `strings.ts`, `time.ts`, `toast.ts`, `urlUtils.ts` with `chrome-extension://`, `devtools://`, and `about:` passthrough)                                   |

## IPC Channel Domains (`consts/ipcChannels/`)

`actions`, `application`, `bookmarks`, `bookmarkTooltip`, `browser`, `browserExtensions`, `contextMenu`, `dialogsWindow`, `downloadManager`, `files`, `git`, `localization`, `module`, `plugins`, `pty`, `quickWeb`, `session`, `shareScreen`, `statics`, `storage`, `toastWindow`, `user`, `userImages`, `utils`.

When adding an IPC method:

1. Add the channel key in `consts/ipcChannels/<domain>.ts`.
2. Add/update payload types in `types/ipc.ts` or the domain type file.
3. Implement main listener in `src/main/ipc/<domain>.ts` and register in `src/main/ipc/index.ts`.
4. Add renderer wrapper in `src/renderer/shared/ipc/<domain>.ts`.

## Plugin API Surface (`types/plugins/` & `consts/index.ts`)

`MODULE_API_VERSION` and `EXTENSION_API_VERSION` read directly from `package.json` `appDetails`.

- Prefer additive, backward-compatible contract changes (optional fields/methods).
- For breaking changes, bump the corresponding API version in `package.json` and update both main and renderer loaders together.

## Runtime Boundary Rules

Code in `src/common` is bundled into Node (Electron main), Preload, and Browser (Vite renderer) targets:

- Do NOT import `electron` runtime APIs (only `type` imports if strictly necessary).
- Do NOT use Node-only modules (`node:fs`, `node:path`) or assume `window`/`document` globals exist unguarded.
- Keep exports pure and serializable; avoid module-level side effects.

## Validate Cross-Process Changes

```bash
npm run validate    # Prettier + ESLint + tsc across both node and web
```
