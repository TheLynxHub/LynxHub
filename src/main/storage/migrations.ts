import SqliteStorageManager from './storageOperations';

/**
 * Handles SQLite storage migration execution.
 * Baseline version starts at current storage version (v1.1).
 */
export class SqliteStorageMigrationManager {
  private readonly migrations = new Map<number, (manager: SqliteStorageManager) => void>([
    [1.2, manager => this.migrate_1_20(manager)],
    [1.3, manager => this.migrate_1_30(manager)],
    [1.4, manager => this.migrate_1_40(manager)],
    [1.5, manager => this.migrate_1_50(manager)],
    [1.6, manager => this.migrate_1_60(manager)],
    [1.7, manager => this.migrate_1_70(manager)],
    [1.8, manager => this.migrate_1_80(manager)],
    [1.9, manager => this.migrate_1_90(manager)],
    [2.0, manager => this.migrate_2_00(manager)],
    [2.1, manager => this.migrate_2_10(manager)],
    [2.2, manager => this.migrate_2_20(manager)],
    [2.3, manager => this.migrate_2_30(manager)],
    [2.4, manager => this.migrate_2_40(manager)],
    [2.5, manager => this.migrate_2_50(manager)],
  ]);

  constructor(private readonly manager: SqliteStorageManager) {}

  /**
   * Migrates storage data in SQLite from older versions to current version.
   * Migrations are applied sequentially based on stored version in meta_storage.
   */
  public runStorageMigrations(currentVersion: number): void {
    try {
      const storageMeta = this.manager.getData('storage');
      const storeVersion = storageMeta?.version ?? currentVersion;

      if (storeVersion >= currentVersion) {
        this.manager.setData('storage', {version: currentVersion});
        return;
      }

      for (const [version, migrationFn] of this.migrations.entries()) {
        if (storeVersion < version && version <= currentVersion) {
          console.log(`[SQLite Storage] Applying migration for v${version}...`);
          migrationFn(this.manager);
        }
      }

      this.manager.setData('storage', {version: currentVersion});
      console.log(`[SQLite Storage] Storage successfully updated to v${currentVersion}`);
    } catch (e) {
      console.error('[SQLite Storage] Failed to migrate storage', e);
    }
  }

  private migrate_1_20(manager: SqliteStorageManager): void {
    const appData = manager.getData('app');
    if (appData && appData.forceReloadConfirm === undefined) {
      manager.updateData('app', {forceReloadConfirm: true});
    }
  }

  private migrate_1_30(manager: SqliteStorageManager): void {
    const browserData = manager.getData('browser');
    if (browserData && (browserData.userAgent === 'chrome' || !browserData.userAgent)) {
      manager.updateData('browser', {userAgent: 'lynxhub'});
    }
  }

  private migrate_1_40(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.commandStatusDots === undefined) {
      manager.updateData('terminal', {commandStatusDots: true});
    }
  }

  private migrate_1_50(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.lineNumbers === undefined) {
      manager.updateData('terminal', {lineNumbers: true});
    }
  }

  private migrate_1_60(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.stickyScroll === undefined) {
      manager.updateData('terminal', {stickyScroll: true});
    }
  }

  private migrate_1_70(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.ipcThrottling === undefined) {
      manager.updateData('terminal', {ipcThrottling: false});
    }
  }

  private migrate_1_80(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.flowControl === undefined) {
      manager.updateData('terminal', {flowControl: true});
    }
  }

  private migrate_1_90(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.pauseAfterExit === undefined) {
      manager.updateData('terminal', {pauseAfterExit: true});
    }
  }

  private migrate_2_00(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.richPathLinkifier === undefined) {
      manager.updateData('terminal', {richPathLinkifier: true});
    }
  }

  private migrate_2_10(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.overviewRulerSearchHighlights === undefined) {
      manager.updateData('terminal', {overviewRulerSearchHighlights: true});
    }
  }

  private migrate_2_20(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.termStickers === undefined) {
      manager.updateData('terminal', {termStickers: true});
    }
  }

  private migrate_2_30(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.linkTooltip === undefined) {
      manager.updateData('terminal', {linkTooltip: true});
    }
  }

  private migrate_2_40(manager: SqliteStorageManager): void {
    const terminalData = manager.getData('terminal');
    if (terminalData && terminalData.scrollbarStyle === undefined) {
      manager.updateData('terminal', {scrollbarStyle: 'modern'});
    }
  }

  private migrate_2_50(manager: SqliteStorageManager): void {
    manager.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS browser_extensions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL,
        store_id TEXT,
        store_url TEXT,
        install_path TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        pinned INTEGER NOT NULL DEFAULT 0,
        toolbar_order INTEGER NOT NULL DEFAULT 0,
        allow_file_access INTEGER NOT NULL DEFAULT 0,
        allow_in_quick_web INTEGER NOT NULL DEFAULT 1,
        site_access_mode TEXT NOT NULL DEFAULT 'all',
        allowed_sites TEXT NOT NULL DEFAULT '[]',
        granted_permissions TEXT NOT NULL DEFAULT '[]',
        auto_update INTEGER NOT NULL DEFAULT 1,
        installed_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_browser_extensions_order
        ON browser_extensions(toolbar_order ASC, installed_at ASC);
    `);

    const rawRow = manager.sqlite.prepare('SELECT data FROM browser_settings WHERE id = ?').get('main') as
      {data: string} | undefined;
    const rawBrowser = rawRow?.data ? JSON.parse(rawRow.data) : undefined;
    if (!rawBrowser?.extensions) {
      manager.updateData('browser', {
        extensions: {
          ...manager.DEFAULT_DATA.browser.extensions,
          ...(rawBrowser?.extensions || {}),
        },
      });
    }
  }
}

export default SqliteStorageMigrationManager;
