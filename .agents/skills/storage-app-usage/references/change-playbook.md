# Storage Change Playbooks

## A) Add a New Field to an Existing Settings Section

1. Add the property to the section type in `src/common/types/storage.ts` (e.g. `AppConfigStorage`, `TerminalStorage`, `BrowserStorage`, `QuickWebStorage`).
2. Add the default value to `DEFAULT_DATA.<section>` in `src/main/storage/index.ts`.
3. Add an incremental migration in `src/main/storage/migrations.ts`:
   - Bump `DEFAULT_DATA.storage.version` (currently `2.4`).
   - Add `[newVer, manager => this.migrate_X_YY(manager)]` to `this.migrations` that backfills the field if `=== undefined`.
4. If used in Redux on boot, add it to `buildPreloadedState()` in `src/renderer/mainWindow/redux/store.ts` (and slice state types).
5. Read/write via `storageIpc.get(...)` / `storageIpc.update(...)`.

## B) Add a New SQLite Table

1. Define the table with Drizzle in `src/main/storage/schema/index.ts`.
2. Add the `CREATE TABLE IF NOT EXISTS ...` statement to `BaseSqliteStorage.ensureTablesExist()` in `src/main/storage/index.ts`.
3. Add CRUD methods in `SqliteStorageManager` (`src/main/storage/storageOperations.ts`), and update `clearStorage()` if user reset should clear it.
4. Expose IPC channels in `src/common/consts/ipcChannels/` + `src/main/ipc/` + `src/renderer/shared/ipc/`.

## C) Add a Storage Utility Action (`storageUtilsIpc`)

1. Add channel constant in `src/common/consts/ipcChannels/storage.ts`.
2. Implement method on `SqliteStorageManager` (`src/main/storage/storageOperations.ts`).
3. Bind channel in `listenStorageUtils()` (`src/main/ipc/storage.ts`) and emit reactive `storageUtilsChannels.on*` via `sendToMain` if Redux listens for updates.
4. Add wrapper in `storageUtilsIpc` (`src/renderer/shared/ipc/storage.ts`).

## D) Touching Extension or Module Storage

- Extensions in main process receive a `Proxy` over `StorageManager` (`src/main/plugins/extensions/utils.ts`) that automatically routes `getCustomData(key)` / `setCustomData(key, val)` to `extension_storage` keyed by `extensionName`.
- Modules can use `getModuleData` / `setModuleData` (`module_storage`) or card-scoped `custom_storage`.

## Validation Checklist

- Run `npm run validate`.
- Restart Electron (`npm run dev`), change the setting/data, restart again, and verify persistence and default backfill for existing DBs.
