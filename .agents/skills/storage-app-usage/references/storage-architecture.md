# Storage Architecture

## Primary Files

- Schema types: `src/common/types/storage.ts` (`AppStorageData`), `src/common/types/session.ts`, `src/common/types/bookmarks.ts`
- Drizzle tables: `src/main/storage/schema/index.ts` (19 tables)
- Base SQLite + DDL + defaults: `src/main/storage/index.ts` (`BaseSqliteStorage`, `DEFAULT_DATA`)
- Operations & encrypted cache: `src/main/storage/storageOperations.ts` (`SqliteStorageManager`)
- Database connections: `src/main/storage/db.ts` (`openSqliteDatabase`, `cleanupLegacyLowdbConfigs`), `db.dev.ts` (`LynxHub-Dev.db`), `db.prod.ts` (`LynxHub.db`)
- Migrations: `src/main/storage/migrations.ts` (`SqliteStorageMigrationManager`)
- IPC & startup hydration: `src/common/consts/ipcChannels/storage.ts`, `src/main/ipc/storage.ts`, `src/renderer/shared/ipc/storage.ts`, `src/renderer/mainWindow/redux/storageInit.ts`, `src/renderer/mainWindow/redux/store.ts`

## Database Location & Pragmas

- **Non-portable**: `app.getPath('userData')` (`LynxHub.db` in prod, `LynxHub-Dev.db` in dev).
- **Portable**: `<exe>/<APP_NAME>_Data/`.
- **Pragmas (`db.ts`)**: `journal_mode = WAL`, `synchronous = NORMAL`, `temp_store = MEMORY`, `mmap_size = 268435456`, `cache_size = -32000`, `busy_timeout = 5000`.
- **Legacy cleanup**: `cleanupLegacyLowdbConfigs()` removes leftover `.config` files from older pre-SQLite installs on startup.

## SQLite Tables (`src/main/storage/schema/index.ts`)

| Category | Tables | Notes |
| --- | --- | --- |
| Settings JSON blobs | `app_settings`, `cards_settings`, `cards_config`, `terminal_settings`, `browser_settings`, `notification_settings`, `plugin_settings`, `performance_settings`, `quick_web_settings` | Keyed by `id`, JSON column `data` + `updated_at` |
| Metadata & KV | `meta_storage`, `custom_storage` | `meta_storage` holds `storage.version` and `session_clean_exit`; `custom_storage` holds general KV |
| Plugin KV | `extension_storage`, `module_storage` | Scoped by `(extension_name, key)` or `(module_name, key)` with unique index |
| Statics metadata | `statics_storage` | Active statics release tag, broken versions, `last_checked_at` |
| Browser encrypted | `browser_history`, `browser_favorites`, `browser_fav_icons` | Encrypted strings via Electron `safeStorage` |
| Bookmarks | `browser_bookmarks` | Tree items (`id`, `parent_id`, `type`, `title`, `url`, `fav_icon`, `show_icon_only`, `order`) |
| Session & crash recovery | `session_storage` | Keys: `'current'`, `'last_closed'`, `'crashed'` (`SessionSnapshot` JSON) |

## Startup & Hydration Flow

1. `classHolder` constructs `StorageManager` (`SqliteStorageManager`) eagerly -> opens SQLite -> `ensureTablesExist()` -> `initializeDefaults()` -> `migrateLegacyBrowserDataToRowTables()` -> `runStorageMigrations()`.
2. `initializeLynxHub()` calls `await storageManager.decryptBrowserData()` and checks `storageManager.isCleanExit()` (copying `'current'` -> `'crashed'` on crash), then marks `markCleanExit(false)`.
3. Renderer calls `initializeStorage()` (`storageIpc.getAll()` + `isDarkMode()`) once before creating the Redux store, mapping values in `buildPreloadedState()`.

## Encrypted Browser Data & DPAPI Caveat

- `browser_history`, `browser_favorites`, and `browser_fav_icons` store `safeStorage`-encrypted values.
- On startup `decryptBrowserData()` populates `decryptedBrowserData` in memory and tracks `favIconEncUrlMap` (mapping decrypted URL -> exact stored ciphertext key because Windows DPAPI ciphertexts are non-deterministic, so re-encrypting the same URL produces different bytes that wouldn't match `WHERE url = ?`).
- Always use `SqliteStorageManager` methods (`getBrowserDataSecurely`, `addBrowserHistory`, `addBrowserFavorite`, `updateBrowserFavIconTitle`, `removeBrowserFavIcon`, etc.) when reading or mutating these tables.
