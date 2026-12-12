# Redux State, Store Hydration & Event Hooks

## Code Map

- Startup cache: `src/renderer/mainWindow/redux/storageInit.ts` (`initializeStorage`, `getStorageData`, `getIsDarkMode`)
- Store & preloader: `src/renderer/mainWindow/redux/store.ts` (`createStore`, `getStore`, `buildPreloadedState`)
- Slices: `src/renderer/mainWindow/redux/reducers/*.ts`
- Middleware: `src/renderer/mainWindow/redux/middleware/actionLogger.ts`
- Hook orchestrator: `src/renderer/mainWindow/hooks/index.tsx` (`AppHooks`)
- Event hooks: `src/renderer/mainWindow/hooks/useEvents.ts` + `hooks/events/*.ts`

## Startup Hydration Model

In `src/renderer/mainWindow/index.tsx`:
1. `await initializeStorage()` performs one parallel fetch (`storageIpc.getAll()` + `applicationIpc.invoke.isDarkMode()`).
2. `await initLocalization(...)` configures language, `dir`, and fonts.
3. `loadModules()` and `loadExtensions()` execute before store creation so extension reducers exist.
4. `createStore(collectErrors)` combines the 12 static reducers with `extensionsData.addReducer` and hydrates via `buildPreloadedState()`.

Important: Slice `initialState` values are fallbacks only — persisted startup values live in `buildPreloadedState()`.

## Static Slices (`redux/reducers/`)

| Slice | Purpose |
| --- | --- |
| `app` | `darkMode`, `fullscreen`, `maximized`, `onFocus`, `isOnline`, `navBar`, `appTitle`, `initializer` (`showWizard`, `isUpgradeFlow`), `showStarPromo` |
| `tabs` | `tabs[]`, `activeTab`, `activePage`, `prevTab` |
| `cards` | `installedCards`, `autoUpdate`, `pinnedCards`, `recentlyUsedCards`, `runningCard[]`, `updateAvailable`, `updatingCards`, `duplicates`, `browserDomReadyIds` |
| `modals` | Global modals only (`updateApp`, `restartModal`) |
| `terminal` | Persisted terminal preferences & `quickCommands` |
| `volume` | `tabVolumes`, `tabMuted`, `tabAudioPlaying`, `globalMuted` |
| `hotkeys` | Active modifier/key capture state + `hotkeys[]` bindings |
| `settings` | Persisted app behavior flags, `searchValue`, `searchWords`, `selectedSection`, update flags |
| `plugins` | Available/installed/sync plugin lists, `selectedPlugin`, install progress/queues |
| `bookmarks` | `tree`, `all`, `visibility`, `newTabBehavior` |
| `session` | `recentlyClosedTabs[]`, `crashedSession`, `showCrashBanner`, `config` (`SessionRestoreConfig`) |
| `user` | Website account profile (`userData`) |
| `triggers` | Ephemeral UI trigger flags (e.g. `reloadBrowserHomePage`) |

## State Ownership Rules

- **Redux**: Cross-tab state, IPC-synchronized state, or persisted app preferences. Note: `cards`, `terminal`, and `session` slices intentionally execute IPC calls (`ptyIpc`, `browserIpc`, `storageIpc`, `sessionIpc`) directly inside reducers — preserve this convention unless migrating intentionally.
- **`useSyncExternalStore`**: Module registry (`plugins/modules/index.ts`), `toolsCardRegistry`, localization (`shared/localization/index.ts`), and `SettingsSearchRegistry`.
- **Per-Card Zustand (`components/card/store.ts`)**: Card-local menu/update/title/overlay states.
- **Local `useState`**: Transient UI state (popovers, form inputs, spinners).

## `AppHooks` & IPC Event Subscriptions

`AppHooks` (`hooks/index.tsx`) mounts globally once and wires:
- `useHtmlAttributes` (dark class, font variables)
- `useRegisterHotkeys`
- `useAppEvents` (`hooks/useEvents.ts`, composing `useSystemEvents`, `useBrowserEvents`, `useContextEvents`, `useCardsEvents`, `useBookmarksEvents`, `usePluginsEvents`, etc.)
- `useFilterPinnedCards`, `useMigrateCardTitles`, `useClearOldFaviconCache`
- `useVolumeSync`, `useCheckPluginLoadFailures`, `useUsageTracker`
- `useSessionSnapshotTracker`, `useSessionRestore`, `usePtyExitListener`

Always return the unsubscribe function from `useEffect` whenever calling `*.on*(...)` IPC listeners.
