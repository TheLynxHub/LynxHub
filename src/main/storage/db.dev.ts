import {APP_NAME} from '@lynx_common/consts';

import {type DatabaseInstance, openSqliteDatabase} from './db';

export type {DatabaseInstance};
export type DevDatabaseInstance = DatabaseInstance;

/**
 * Creates and initializes the development SQLite database connection.
 * Database file: LynxHub-Dev.db
 */
export function createDevDatabase(): DatabaseInstance {
  return openSqliteDatabase(`${APP_NAME}-Dev.db`, true);
}
