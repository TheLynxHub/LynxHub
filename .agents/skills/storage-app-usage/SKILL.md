---
name: storage-app-usage
description: Implement and maintain LynxHub persistent storage and how that data is consumed in the app, including schema updates, default values, SQLite migrations, encrypted browser history handling, storage IPC channels/handlers/wrappers, and renderer storage initialization. Use when adding, renaming, or removing storage fields, changing persistence behavior in `src/main/storageSqlite/**`, or wiring storage data through `src/main/ipc/storage.ts`, `src/common/consts/ipcChannels/storage.ts`, and `src/renderer/**`.
---

# Storage App Usage

Use this skill before changing storage shape, storage behavior, or how persisted values are loaded and used by renderer state. Primary storage is backed by **SQLite** (`better-sqlite3`) and **Drizzle ORM** located in `src/main/storageSqlite/`.

## Workflow

1. Start with schema and defaults:
   - Update `src/common/types/storage.ts` first.
   - Update SQLite Drizzle schemas under `src/main/storageSqlite/schema/` (or table DDL in `ensureTablesExist()`).
   - Update `DEFAULT_DATA` defaults in `src/main/storageSqlite/index.ts`.
   - If backward compatibility is needed, add migration logic in `src/main/storageSqlite/migrations.ts` (`SqliteStorageMigrationManager`), or `src/main/storageSqlite/migrateFromLowdb.ts` for legacy LowDB data.
2. Trace and update storage runtime:
   - Main storage operations: `src/main/storageSqlite/storageOperations.ts` (`SqliteStorageManager`).
   - Base SQLite manager: `src/main/storageSqlite/index.ts` (`BaseSqliteStorage`).
   - Storage manager lifecycle: `src/main/managers/classHolder.ts`, `src/main/index.ts`.
   - Encrypted browser data flow: `decryptBrowserData()` and `updateBrowserDataSecurely()` in `src/main/storageSqlite/storageOperations.ts`.
3. Keep IPC layers aligned:
   - Channel constants: `src/common/consts/ipcChannels/storage.ts`.
   - Main listener bindings: `src/main/ipc/storage.ts`.
   - Renderer wrappers: `src/renderer/shared/ipc/storage.ts`.
4. Verify renderer consumption:
   - Startup cache and single-call bootstrap: `src/renderer/mainWindow/redux/storageInit.ts`.
   - Preloaded Redux mapping: `src/renderer/mainWindow/redux/store.ts`.
   - Any feature component reading or writing storage.
5. Validate:
   - `npm run typecheck`
   - Smoke test changed flows in app (settings save/reload, startup behavior, card config behavior, browser history/favorites if touched).

## Core Invariants

- `src/common/types/storage.ts` is the source of truth for storage shape.
- SQLite tables and Drizzle ORM schema definitions live in `src/main/storageSqlite/schema/`.
- `DEFAULT_DATA.storage.version` and `DEFAULT_DATA` in `src/main/storageSqlite/index.ts` must stay synchronized.
- Storage channel changes must be mirrored across constants, main listeners, and renderer wrappers.
- Browser history/favorites/favIcons are stored encrypted in SQLite tables (`browser_history`, `browser_favorites`) and must be accessed via `SqliteStorageManager`.
- Renderer prefers single startup fetch (`storageIpc.getAll`) and maps cached storage to Redux preloaded state.

## Do Not Skip

- If adding a new persisted field or domain table:
  1. Add type in `src/common/types/storage.ts`.
  2. Update table creation / schema in `src/main/storageSqlite/schema/` and `src/main/storageSqlite/index.ts`.
  3. Add default value in `DEFAULT_DATA` inside `src/main/storageSqlite/index.ts`.
  4. Wire IPC and renderer usage if user-facing.
- If editing browser storage behavior, preserve encryption/decryption path and decrypted cache updates in `SqliteStorageManager`.
- If changing card-related storage operations, keep corresponding `storageUtilsIpc.send.on*` update events intact so renderer remains synchronized.

## References

- Storage architecture and data flow: `references/storage-architecture.md`
- Change checklists and common patterns: `references/change-playbook.md`

