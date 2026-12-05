# Redux State And Events

## Scope

Use this reference when changing state shape, reducer behavior, startup hydration, or IPC-driven event synchronization.

## Code Map

- Store setup: `src/renderer/mainWindow/redux/store.ts`
- Storage preload cache: `src/renderer/mainWindow/redux/storageInit.ts`
- Reducers: `src/renderer/mainWindow/redux/reducers/*.ts`
- App hook entry: `src/renderer/mainWindow/hooks/index.tsx`
- Event orchestration:
`src/renderer/mainWindow/hooks/useEvents.ts`
`src/renderer/mainWindow/hooks/events/*.ts`

## Store Initialization Model

Startup order in `src/renderer/mainWindow/index.tsx`:

1. `initializeStorage()` does a single IPC fetch of all storage + system dark mode.
2. Modules and extensions load (`loadModules`, `loadExtensions`).
3. `createStore(collectErrors)` builds Redux with static reducers plus extension reducers.

## Preloaded State Rules

- Most initial reducer data comes from `buildPreloadedState()` in `redux/store.ts`, not reducer defaults.
- Reducer defaults are fallback values only.
- Dark mode, initializer wizard flags, card lists, terminal settings, hotkeys, and volume all come from preloaded state.

## Reducer Patterns In This Codebase

This app intentionally mixes pure and side-effecting reducers.
Do not "purify" slices without coordinating behavior changes.

Examples of in-reducer side effects:

- `terminal.setTerminalState` writes to storage via IPC.
- `cards.addRunningCard/addRunningEmpty/stopRunningCard` send browser and PTY IPC commands.

This is a project-level convention, not accidental.

## State Ownership Guidelines

Use Redux when:

- Data must be shared across tabs/components.
- UI state must react to IPC events.
- Value needs persistence sync with storage.

Use local component state when:

- UI-only temporary state (input focus, popover open, local fetch spinner).

Use module-level stores when:

- Plugin module registry data that must live outside React render cycles
(`plugins/modules/index.ts` with `useSyncExternalStore`).

Use per-card Zustand store when:

- Isolated card instance state used only by that rendered card
(`components/card/store.ts`).

## IPC -> Redux Event Flow

Primary binding hub:

- `useIpcEvents` in `hooks/events/useSystemEvents.ts`

Other key event hooks:

- `useBrowserEvents` updates tab title/loading/favicon/url state.
- `useContextEvents` handles stop/relaunch process actions.
- `useCheckCardsUpdate`, `useCheckPluginsUpdate` sync update status.
- `useVolumeSync` maps browser audio/volume events into volume slice.

## Slice-Specific Notes

- `tabs`: source of UI navigation truth for page and active tab.
- `cards`: runtime ownership for running sessions and browser instances.
- `modals`: tab-scoped modal arrays plus global modal flags.
- `terminal`: persisted terminal preferences and quick commands.
- `volume`: per-tab and global browser audio state.
- `plugins`: installation/update/sync queues and selected plugin.
- `settings`: app configuration and settings-search state.

## High-Risk Changes

- Renaming reducer keys without updating selectors/hooks.
- Moving storage writes out of reducers without replacing side effects elsewhere.
- Adding new IPC events without cleanup in `useEffect` return functions.
- Forgetting to update `PreloadState` type and preloaded builder when adding persisted fields.

## Safe Change Checklist

- Added state field:
1. Type in reducer state + `types/reducers.ts` if needed
2. Preload in `buildPreloadedState()` if persisted
3. Selector/hook usage update
- Added IPC-driven state:
1. Add event listener in correct event hook
2. Dispatch reducer action
3. Cleanup listener in return
- Added extension reducer:
verify it is exposed through `extensionsData.addReducer` before `createStore`.
