import {join} from 'node:path';

import {APP_NAME} from '@lynx_common/consts';
import {getExePath, isPortable} from '@lynx_main/utils';
import type {Database as SqliteDatabase} from 'better-sqlite3';
import Database from 'better-sqlite3';
import {type BetterSQLite3Database, drizzle} from 'drizzle-orm/better-sqlite3';
import {app} from 'electron';
import fs from 'graceful-fs';

import * as schema from './schema';

export type DatabaseInstance = {
  sqlite: SqliteDatabase;
  db: BetterSQLite3Database<typeof schema>;
  dbPath: string;
};

/**
 * Removes legacy LowDB `.config` files from the data directory so users coming
 * from older LowDB versions start with a clean SQLite database.
 */
function cleanupLegacyLowdbConfigs(dataDir: string, dbPath: string, isDevMode: boolean): void {
  try {
    if (!fs.existsSync(dataDir)) return;

    const hasExistingDb = fs.existsSync(dbPath);
    const entries = fs.readdirSync(dataDir, {withFileTypes: true});
    const legacyConfigFiles = entries
      .filter(entry => {
        if (!entry.isFile() || !entry.name.endsWith('.config')) return false;
        return isDevMode ? entry.name.endsWith('-Dev.config') : !entry.name.endsWith('-Dev.config');
      })
      .map(entry => entry.name);

    if (legacyConfigFiles.length === 0) return;

    for (const file of legacyConfigFiles) {
      fs.rmSync(join(dataDir, file), {force: true});
    }

    if (!hasExistingDb) {
      // Remove any orphaned WAL/SHM sidecar files if no database file exists yet
      fs.rmSync(`${dbPath}-wal`, {force: true});
      fs.rmSync(`${dbPath}-shm`, {force: true});
      console.log('[SQLite Storage] Detected legacy LowDB config files; reset to a clean SQLite start.');
    } else {
      console.log('[SQLite Storage] Removed obsolete legacy LowDB config files.');
    }
  } catch (error) {
    console.warn('[SQLite Storage] Failed to clean up legacy LowDB config files:', error);
  }
}

/**
 * Creates and initializes a SQLite database connection with WAL mode and performance pragmas.
 */
export function openSqliteDatabase(dbFileName: string, isDevMode: boolean): DatabaseInstance {
  let dataDir = app.getPath('userData');

  if (isPortable()) {
    dataDir = join(getExePath(), `${APP_NAME}_Data`);
  }

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, {recursive: true});
  }

  const dbPath = join(dataDir, dbFileName);
  cleanupLegacyLowdbConfigs(dataDir, dbPath, isDevMode);

  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('temp_store = MEMORY');
  sqlite.pragma('mmap_size = 268435456');
  sqlite.pragma('cache_size = -32000');
  sqlite.pragma('busy_timeout = 5000');

  const db = drizzle(sqlite, {schema});
  return {sqlite, db, dbPath};
}
