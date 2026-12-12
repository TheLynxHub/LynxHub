---
name: storage-app-usage
description: Implement and maintain LynxHub persistent SQLite storage (better-sqlite3 + Drizzle ORM) and how data hydrates into Redux and UI. Use when adding, renaming, or removing storage fields/tables, writing SQLite migrations, touching encrypted browser history/favorites/favicons, bookmarks, session snapshots, or storage IPC (`src/main/storage/**`, `src/common/types/storage.ts`, `src/main/ipc/storage.ts`, `src/renderer/shared/ipc/storage.ts`, `src/renderer/mainWindow/redux/storageInit.ts`).
---

# Storage & App Persistence

LynxHub uses **SQLite** (`better-sqlite3` in WAL mode) + **Drizzle ORM** under `src/main/storage/`.

## Workflow (Add or Change Persisted State)

1. **Contracts & Schema**:
   - Update `src/common/types/storage.ts` (`AppStorageData` and section types).
   - Update Drizzle table definitions in `src/main/storage/schema/index.ts` and DDL in `BaseSqliteStorage.ensureTablesExist()` (`src/main/storage/index.ts`).
   - Update `DEFAULT_DATA` in `src/main/storage/index.ts`.
2. **Migrations** (for existing user databases):
   - Bump `DEFAULT_DATA.storage.version` and register a versioned step in `SqliteStorageMigrationManager` (`src/main/storage/migrations.ts`).
3. **Operations & IPC**:
   - Add domain methods in `SqliteStorageManager` (`src/main/storage/storageOperations.ts`).
   - Wire IPC channels across `src/common/consts/ipcChannels/storage.ts`, `src/main/ipc/storage.ts` (`listenStorage` / `listenStorageUtils`), and `src/renderer/shared/ipc/storage.ts`.
4. **Renderer Hydration & Sync**:
   - Map persisted startup values in `buildPreloadedState()` (`src/renderer/mainWindow/redux/store.ts`), fed by `initializeStorage()` (`src/renderer/mainWindow/redux/storageInit.ts`).
   - If card or reactive fields change at runtime, keep `storageUtilsIpc.send.on*` events and `useIpcEvents` (`hooks/events/useSystemEvents.ts`) aligned.
5. **Validate**:
   - Run `npm run validate` (since `src/common`, `src/main`, and `src/renderer` are involved), restart Electron, and verify values persist across restarts.

## Non-Negotiable Invariants

- `src/common/types/storage.ts` is the TypeScript source of truth for `AppStorageData`.
- Never write unencrypted browser history/favorites/favicons via raw `updateData('browser', ...)` — always go through `SqliteStorageManager` secure helpers (`getBrowserDataSecurely`, `updateBrowserDataSecurely`, `addBrowser*`, `removeBrowser*`, `favIconEncUrlMap`).
- Keep portable path conversion intact (`isPortable()` -> `getRelativePath` / `getAbsolutePath`) when persisting card/preOpen paths.

## References

- Database architecture, all 19 SQLite tables, encryption & paths: [references/storage-architecture.md](references/storage-architecture.md)
- Step-by-step change playbooks & verification: [references/change-playbook.md](references/change-playbook.md)
