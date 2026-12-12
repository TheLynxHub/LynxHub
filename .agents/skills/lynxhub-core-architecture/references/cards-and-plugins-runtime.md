# Cards & Runtime Plugin Composition

## What a Card Is

A module card combines metadata, renderer methods, and main-process methods defined in `src/common/types/plugins/modules.ts` (`CardData`, `CardRendererMethods`, `MainModules`).

- Identity & UI: `id`, `title`, `repoUrl`, `description`, `bgUrl`, `type` (`'image' | 'text' | 'audio' | 'tools' | 'games' | 'agents' | 'others'`), `actions` (`CardModuleActions`)
- Lifecycle: `installationType`, `uninstallType`, `extensionsDir`, `arguments`
- Hooks: `manager` (install/update stepper), `cardInfo`, `readMe`, URL-catching, argument serialization

## Loading Pipeline (Modules & Extensions)

- **Main (`src/main/plugins/`)**:
  - `PluginManager` validates folders in `<AppData>/Plugins/<id>/v<version>/` and collects `lynxplugin://<id>` addresses.
  - `ModuleManager` imports `module/src/main` (dev if present) or `scripts/main.mjs` (prod), filters `plugin.disabledCards`, and calls `mainIpc()` during `listenForChannels()`.
  - `ExtensionManager` imports `extension/src/main/lynxExtension` (dev if present) or `scripts/main/mainEntry.cjs` (prod) and runs `onAppReady`, `listenForChannels`, `onReadyToShow`, `trayMenu_AddItem`.
- **Renderer (`src/renderer/mainWindow/plugins/`)**:
  - `modules/index.ts`: imports `@lynx_module/renderer` (dev if present) or `lynxplugin://<id>/scripts/renderer.mjs` (prod); filters `disabledCards`; replays `cards.duplicated` (`duplicateCard`, `removeDuplicatedCard`); stores parallel indexes (`allModules`, `allCards`, `allCardDataWithPath`, `allCardArguments`, `allCardMethods`, Fuse `cardSearchIndex`) exposed via `useSyncExternalStore`.
  - `extensions/index.ts` & `loader.ts`: imports `@lynx_extension/renderer/Extension` (dev if present) or Module Federation remotes (`<address>/scripts/renderer/rendererEntry.mjs`); populates `extensionsData` and `extensionRendererApi` (including `events`, `ipcEvents`, `toast`, `i18n`, `cards.registerToolsCard`).
  - `modules/toolsRegistry.ts`: `toolsCardRegistry` lets extensions register custom cards on the Tools page via `useSyncExternalStore`.

*(Both main and renderer skip missing dev `module/` or `extension/` repos cleanly via `optionalDevPlugins` in `electron.vite.config.ts` and `try/catch` guards. `--unload-plugins` disables loading all plugins on boot.)*

## Card Rendering & Actions

- List & instance creation: `components/card/RenderList.tsx` + `Wrapper.tsx` (creates per-card Zustand store via `createCardStore`, accessed via `useCardStore`).
- Card UI: `Card.tsx`, `Header.tsx`, `Footer.tsx`, `menu/Installed.tsx`, `menu/Uninstalled.tsx`, `menu/moduleActions/` (`ModuleActionsMenu.tsx`, `useModuleActions.ts`, `actionExecutor.ts`).
- Actions (`components/card/useCardActions.ts`):
  - `startAi()`: emits `before_card_start`, runs extension auto-update if enabled, otherwise calls `ptyIpc.process(id, id)`, updates recently-used cards, and dispatches `cardsActions.addRunningCard({tabId, id})`.
  - `Ctrl+Click` on installed card (`openSession()`): opens a `type: 'both'` empty session (`addRunningEmpty`) in the card's `dir`.
  - `install()`: emits `before_card_install` and opens `InstallModal` when `getCardMethod(allMethods, id, 'manager')` exists.
- `useCardOverlayState` manages per-card dialog open states inside Zustand (`overlayStates`).

## Compatibility Rules

- Keep shared types in `src/common/types/plugins/*` as the source of truth.
- Keep `getCardMethod` and `MainModules` method lookups defensive (optional methods) so existing modules never break on new optional hooks.
