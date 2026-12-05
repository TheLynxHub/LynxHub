# Change Playbook

## Add New Persisted Field

1. Update type in `src/common/types/storage.ts`.
2. Update table creation DDL or schema in `src/main/storageSqlite/index.ts` and `src/main/storageSqlite/schema/`.
3. Add default in `DEFAULT_DATA` in `src/main/storageSqlite/index.ts`.
4. If field is renderer-facing:
   - Add usage in renderer via `storageIpc.get/update` or `storageUtilsIpc`.
   - Update Redux preloaded mapping in `src/renderer/mainWindow/redux/store.ts` when needed.

## Add New Storage Utility Action

1. Add channel in `src/common/consts/ipcChannels/storage.ts`.
2. Add main-side binding in `src/main/ipc/storage.ts` (on/handle/send path).
3. Add renderer wrapper in `src/renderer/shared/ipc/storage.ts`.
4. Add or reuse storage manager method in `src/main/storageSqlite/storageOperations.ts` (`SqliteStorageManager`).
5. Keep update event emission (`storageUtilsIpc.send.on*`) when renderer depends on reactive updates.

## Change Existing Field Name

1. Rename type in `src/common/types/storage.ts`.
2. Update all reads/writes in `src/main/storageSqlite/**`, `src/main/ipc/storage.ts`, and `src/renderer/**`.
3. Update table schema or columns in `src/main/storageSqlite/index.ts` and `src/main/storageSqlite/schema/`.
4. Verify startup preload still maps field correctly in `src/renderer/mainWindow/redux/store.ts`.

## Browser History/Favorites Changes

1. Work through secure APIs in `SqliteStorageManager`:
   - `getBrowserDataSecurely`
   - `updateBrowserDataSecurely`
   - `addBrowser*`, `removeBrowser*`, favicon helpers
2. Ensure decrypted cache initialization still happens during startup (`storageManager.decryptBrowserData()` in `src/main/index.ts`).

## Validation Checklist

- Run `npm run typecheck`.
- Restart app and verify persisted values survive reload.
- For changed settings fields, verify both:
  1. UI reflects stored value on startup.
  2. UI updates persist immediately after interaction.
- For card config changes (`preCommands`, `customRun`, `preOpen`, `args`), verify install flow and launch config modal interactions.


