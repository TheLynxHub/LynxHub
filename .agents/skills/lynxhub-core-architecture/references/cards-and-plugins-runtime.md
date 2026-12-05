# Cards And Plugin Runtime

## Scope

Use this reference when changing what cards are, how cards render/run, or how plugin modules/extensions load and expose capabilities.

## What A "Card" Is

A card is module-provided metadata + renderer methods + main methods.

Primary contract:

- `src/common/types/plugins/modules.ts` (`CardData`, `CardRendererMethods`, `MainModules`)

Card fields include:

- Identity: `id`, `title`, `repoUrl`, `description`
- Behavior: `installationType`, `uninstallType`, `type`
- Optional configs: `arguments`, `extensionsDir`
- Renderer methods: URL catching, install/update flows, card info, arg parsing

## Card Loading Pipeline

### Renderer Side

- Loader: `src/renderer/mainWindow/plugins/modules/index.ts`
- Source:
- Dev: `@lynx_module/renderer`
- Prod: plugin addresses -> `${address}/scripts/renderer.mjs`
- Disabled cards (`plugin.disabledCards`) are filtered out before registration.
- Loaded state is maintained in module-level arrays (`allModules`, `allCardDataWithPath`, etc.) and exposed with `useSyncExternalStore`.

### Main Side

- Loader: `src/main/plugins/modules/index.ts` (`ModuleManager`)
- Source:
- Dev: `module/src/main`
- Prod: `${pluginFolder}/scripts/main.mjs`
- Main methods are filtered by disabled cards.
- Main methods are later used for run commands, update checks, and uninstall behavior.

## Card Rendering Runtime

- Home/page card list:
`components/card/RenderList.tsx` + `components/card/index.tsx`
- Per-card store: Zustand per instance (`components/card/store.ts`).
- Card UI:
`components/card/Card.tsx`, footer/menu items under `components/card/menu/*`.
- Running card state tracked in Redux `cards.runningCard`.

## Card Actions And Running Behavior

Primary action hook:

- `components/card/useCardActions.ts`

Flow highlights:

- `startAi()`:
1. emit extension event `before_card_start`
2. optional extension auto-update path
3. else `ptyIpc.process(id, id)` + `cardsActions.addRunningCard({tabId, id})`
- `install()`:
opens install UI modal when module manager method exists.

Running card creation side-effects:

- `cards.addRunningCard` creates browser instance (via IPC) and defaults currentView to terminal.
- `cards.addRunningEmpty` can create browser-only, terminal-only, or both.
- `cards.stopRunningCard` removes browser view and clears dom-ready state for that running ID.

## Duplicate Cards

Implemented in renderer module loader:

- `duplicateCard`, `removeDuplicatedCard` in `plugins/modules/index.ts`
- Persisted in storage `cards.duplicated`, replayed on module load (`commitModuleState`).

## Plugin System: Modules + Extensions

### Plugin Manager

- Entry: `src/main/plugins/index.ts` (`PluginManager`)
- Validates folder structure using `pluginFolders` in `src/main/plugins/constants.ts`.
- Required files:
- Module: `scripts/main.mjs` and `scripts/renderer.mjs`
- Extension: `scripts/main/mainEntry.cjs` and `scripts/renderer/rendererEntry.mjs`

### Extension Loading

Renderer:

- `src/renderer/mainWindow/plugins/extensions/index.ts`
- Dev: `@lynx_extension/renderer/Extension`
- Prod: Module Federation remotes from `${address}/scripts/renderer/rendererEntry.mjs`
- Initializes extension via `InitialExtensions(...)` and mutates `extensionsData`.

Main:

- `src/main/plugins/extensions/index.ts`
- Dev: `extension/src/main/lynxExtension`
- Prod: `${folder}/scripts/main/mainEntry.cjs`
- Lifecycle callbacks (`listenForChannels`, `onAppReady`, `onReadyToShow`, tray items) managed by `src/main/plugins/extensions/api.ts`.

## What Extensions Can Do

Renderer API capabilities are broad and centralized in:

- `src/renderer/mainWindow/plugins/extensions/loader.ts`
- `src/common/types/plugins/extensions/api.ts`

Extensions can:

- Add/replace titlebar/statusbar/nav/router/page components
- Replace/add modals and markdown viewer
- Add custom hooks and reducers
- Replace/customize card rendering and menus
- Listen/emit extension events
- Configure per-card terminal pre-commands

Main extension API capabilities:

- Register lifecycle callbacks
- Add tray menu items
- Access managers through extension utils (storage/app/module)
- Use `node-pty` from extension utils

## Compatibility Rules

- Shared plugin contracts in `src/common/types/plugins/**` are the source of truth.
- If module/extension API changes:
1. update shared types
2. update renderer loaders/call sites
3. update main loaders/call sites
- Plugin install/uninstall/sync changes do not hot-reload runtime cards/extensions automatically; preserve restart expectations unless explicitly redesigning.

## Safe Change Checklist

- Added renderer card method:
update `CardRendererMethods` and call sites using `getCardMethod`.
- Added main method:
update `MainModules` types and `ModuleManager` usage.
- Changed plugin entry path:
update `pluginFolders` and all build/runtime references.
- Changed extension API:
update type definitions and `extensionRendererApi` implementation together.
