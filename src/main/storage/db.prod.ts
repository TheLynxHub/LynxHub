import {APP_NAME} from '@lynx_common/consts';

import {type DatabaseInstance, openSqliteDatabase} from './db';

export type ProdDatabaseInstance = DatabaseInstance;

/**
 * Creates and initializes the production SQLite database connection.
 * Database file: LynxHub.db
 */
export function createProdDatabase(): ProdDatabaseInstance {
  return openSqliteDatabase(`${APP_NAME}.db`, false);
}
