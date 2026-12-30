# LynxHub Renderer (`src/renderer`)

React 19 + TypeScript + HeroUI v3 + Tailwind CSS v4 frontend for the main desktop window and auxiliary windows.

## Directory Map

| Path                        | Ownership                                                                                                                                                                                                                                                                                                                   |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mainWindow/`               | Primary app UI, Redux store, tabs, pages, session terminal/browser, bookmarks, cards, modals                                                                                                                                                                                                                                |
| `childWindows/contextMenu/` | Unified overlay app (`contextMenu.html`): right-click (incl. extension `ExtensionItems`), `BrowserExtensionsMenu`, `ExtensionIconContextMenu`, `window_dialogs`, `FindInPage`, `BrowserScale`, `Volume`, `downloads`, `LinkPreview`, `BookmarkTooltip`, `ShareScreen`, `QuickWebSwitcher`, `TabContextMenu`, `confirm_warn` |
| `childWindows/quickWeb/`    | Standalone QuickWeb floating browser shell (`quickWeb.html`) with compact pinned browser extensions strip and Puzzles menu                                                                                                                                                                                                  |
| `childWindows/loading/`     | Startup splash window with 20+ WebGL/Canvas animations (`loading.html`)                                                                                                                                                                                                                                                     |
| `childWindows/toast/`       | Standalone notification/error dialog window (`toast.html`)                                                                                                                                                                                                                                                                  |
| `shared/`                   | Cross-window utilities: `ipc/`, `localization/`, `locales/`, `HeroUIProvider.tsx`, `styles.css`, `sentry/`, `assets/`                                                                                                                                                                                                       |
| `*.html`                    | Multi-entry HTML files registered in `electron.vite.config.ts` (`index`, `loading`, `contextMenu`, `toast`, `quickWeb`)                                                                                                                                                                                                     |

## Boot Sequence (`mainWindow/index.tsx`)

1. `initializeStorage()` fetches all persisted data + dark mode state in one IPC call (`storageIpc.getAll()` + `isDarkMode()`).
2. `initLocalization(language, customFont)` sets `<html lang dir>` and font stack CSS variables before any UI renders.
3. `loadModules()` imports cards (`@lynx_module/renderer` in dev if present, or `lynxplugin://.../scripts/renderer.mjs` in prod).
4. `loadExtensions()` imports extensions (`@lynx_extension/renderer/Extension` in dev if present, or Module Federation remotes in prod).
5. `createStore(collectErrors)` builds Redux with static reducers + extension reducers + preloaded storage state (`buildPreloadedState()`).
6. `<App />` renders `<I18nProvider>`, `<AppHooks />`, `<Initializer />` (onboarding wizard), `<ExtensionHooks />`, `<Background />`, `<TitleBar />`, `<MainContents />`, `<ToastProviders />`, `<Modals />`, and `<DragDropOverlay />`.

## Main Window Architecture

- **Tabs & Routing (`layouts/`)**: `MainContents` renders `<TabWrapper>` per open tab (`id="${tab.id}_wrapper"`, providing `TabContext` / `useCurrentTabId`) and `<AppPages>`. When a tab owns a `runningCard`, `AppPages` renders `<SessionView>`; otherwise it renders the mapped page (or extension replacement/custom page).
- **Tab-Scoped Modals (`components/TabModal.tsx`, `TabAlertDialog.tsx`)**: All tab/card modals use `<TabModal>` or `<TabAlertDialog>`, which portal into `#${tabId}_wrapper` via `UNSAFE_PortalProvider` so switching tabs hides modals without losing state (and restore `document.body` portal inside the dialog body for popovers). Global `modals` Redux slice only holds `updateApp` and `restartModal`.
- **State Model**:
  - **Redux Toolkit (`redux/reducers/`)**: 13 slices (`app`, `tabs`, `user`, `cards`, `modals`, `terminal`, `volume`, `hotkeys`, `settings`, `plugins`, `bookmarks`, `session`, `browserExtensions`) plus injected extension reducers. Note: `cards`, `terminal`, and `session` reducers intentionally trigger IPC side effects.
  - **`useSyncExternalStore`**: Module cards (`plugins/modules/index.ts`), `toolsCardRegistry` (`plugins/modules/toolsRegistry.ts`), localization (`shared/localization/index.ts`), and settings search (`pages/settings/SettingsSearchRegistry.ts`).
  - **Per-Card Zustand (`components/card/store.ts`)**: Isolated card UI state and `overlayStates`.
- **Session Features (`features/`)**:
  - `session/terminal/`: `XTermCore`/`useXTerm` + custom addons (`ShellIntegrationAddon`, `CommandDetectionStore`, `RichLinkifierAddon`, `LineNumbersAddon`, `DecorationAddon`, `TermStickers`, `TerminalStickyScroll`).
  - `session/browser/`: `BrowserViewPlaceholder` (`useElementResizing` -> `resizeBrowserView`), `BrowserHome`, `BrowserError`, `useBrowser`, and `topBar/browser/BrowserExtensionsBar.tsx` (one-click Chrome Web Store / Edge Add-ons install pill, pinned extension icons/badges, Puzzles button).
  - `bookmarks/`: `BookmarksBar`, `BookmarkFolder`, `BookmarkItem`, `useBookmarks`.
  - `pages/settings/items/browser/extensions/`: `BrowserExtensionsSettingsSection`, `InstallExtensionModal` (Chrome Web Store, Edge Add-ons, CRX/ZIP, Unpacked), and `ExtensionDetailsModal` (Overview & Settings, Permissions & Shortcuts, Developer & Diagnostics with Storage Inspector).
- **Settings Search**: Any new settings section/item must register search metadata in `pages/settings/SettingsSearchRegistry.ts` (`BUILTIN_SECTION_SEARCH_TEXTS` / `SettingsSection`) and wrap controls in `<SettingsFilterItem>`.

## Conventions & Guardrails

- **IPC**: Never call raw `window.electron.ipcRenderer` in components; use wrappers in `@lynx_shared/ipc/*` and always clean up `on(...)` subscriptions on unmount.
- **UI & Styling**: Always use HeroUI v3 (`@heroui/react` + `@heroui/styles`) and Tailwind v4 (`mainWindow/index.css` / `shared/styles.css`). Never use HeroUI v2 tokens (`text-small`, `rounded-medium`, `primary`, `content1-4`, `default-500`).
- **Icons**: `@solar-icons/react/<style>` (`*Icon` suffix, `bold-duotone` primary), fallback `lucide-react`, brands `@icons-pack/react-simple-icons`. Never use wildcard imports.
- **Localization**: Wrap all user-facing strings in `t('key', 'Default')` from `@lynx_shared/localization`. Keep RTL (`dir="rtl"`) safe using logical Tailwind spacing (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`).
- **Path Aliases**: `@lynx/*` (`src/renderer/mainWindow/*`), `@lynx_shared/*` (`src/renderer/shared/*`), `@lynx_assets/*` (`src/renderer/shared/assets/*`), `@lynx_common/*` (`src/common/*`), `@lynx_module/*`, `@lynx_extension/*`.

## Validate Renderer Changes

```bash
npm run validate:web    # Prettier + ESLint + tsc --noEmit (tsconfig.web.json)
npm run validate        # Use if src/common/** also changed
```

> Renderer-only changes apply live via Vite HMR or CDP reload (`http://127.0.0.1:9333`).
