# Storage Architecture

## Primary Files

- Schema definitions: `src/common/types/storage.ts`
- SQLite Drizzle schemas: `src/main/storage/schema/`
- Base SQLite manager + DDL + default data: `src/main/storage/index.ts` (`BaseSqliteStorage`)
- High-level SQLite storage operations: `src/main/storage/storageOperations.ts` (`SqliteStorageManager`)
- Database initialization & legacy LowDB config cleanup: `src/main/storage/db.ts`, `src/main/storage/db.dev.ts`, `src/main/storage/db.prod.ts`
- Channel constants: `src/common/consts/ipcChannels/storage.ts`
- Main IPC bindings: `src/main/ipc/storage.ts`
- Renderer IPC wrappers: `src/renderer/shared/ipc/storage.ts`
- Renderer startup storage cache: `src/renderer/mainWindow/redux/storageInit.ts`
- Redux preloaded mapping: `src/renderer/mainWindow/redux/store.ts`

## Runtime Flow

1. Main process constructs `StorageManager` (`SqliteStorageManager`) in `src/main/managers/classHolder.ts`.
2. `BaseSqliteStorage` (`src/main/storage/index.ts`) initializes SQLite database in WAL mode using `better-sqlite3` and `drizzle-orm`.
3. `BaseSqliteStorage.ensureTablesExist()` ensures required tables exist (`meta_storage`, `app_settings`, `cards_settings`, `cards_config`, `terminal_settings`, `browser_settings`, `browser_history`, `browser_favorites`, `browser_fav_icons`, `notification_settings`, `plugin_settings`, `performance_settings`, `custom_storage`, `extension_storage`, `module_storage`, `statics_storage`, `quick_web_settings`, `session_storage`).
4. On opening the database, `cleanupLegacyLowdbConfigs()` removes any legacy LowDB `.config` files so users upgrading from old LowDB versions get a clean SQLite start. `SqliteStorageMigrationManager` runs incremental SQLite schema migrations.
5. `SqliteStorageManager` (`src/main/storage/storageOperations.ts`) exposes domain methods for cards, browser, notifications, plugins, performance, and custom key-value storage.
6. `listenStorage()` and `listenStorageUtils()` in `src/main/ipc/storage.ts` bind IPC channels to storage manager methods.
7. Renderer uses `src/renderer/shared/ipc/storage.ts` wrappers to get/update storage and to listen for storage utility events.
8. Main window renderer initializes once via `initializeStorage()` (`storageIpc.getAll()`), then builds Redux preloaded state from cached storage.

## Stored Data Location

- SQLite database file: `lynxhub.db` (or `lynxhub-dev.db` in dev mode).
- Non-portable mode: app data under `app.getPath('userData')`.
- Portable mode: data under `<exe>/<APP_NAME>_Data/`.

## Encrypted Browser Data

- Browser tables (`browser_history`, `browser_favorites`) store encrypted payload fields.
- `SqliteStorageManager.decryptBrowserData()` builds in-memory decrypted cache upon app startup.
- `SqliteStorageManager.getBrowserDataSecurely()` reads decrypted cache.
- `SqliteStorageManager.updateBrowserDataSecurely()` updates decrypted cache, encrypts fields, then persists to SQLite tables.
- Do not write these browser fields directly with plain `updateData('browser', ...)` unless values are already encrypted.

## Versioning and Migrations

- Schema version lives at `storage.version` in `DEFAULT_DATA`.
- Tables are defined and initialized in `src/main/storage/index.ts` and `src/main/storage/schema/`.
- Incremental schema migrations are handled by `SqliteStorageMigrationManager` in `src/main/storage/migrations.ts`.


