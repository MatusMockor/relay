import type { SqliteDatabase } from '../database/sqlite-database';
import { openExpoDatabase, type OpenExpoDatabaseOptions } from '../expo/open-expo-database';
import { opSqliteAsExpo } from './op-sqlite-as-expo';
import type { OpSqliteDatabaseLike } from './op-sqlite-database-like';

export const MOBILE_PRAGMAS = [
  'PRAGMA journal_mode = WAL',
  'PRAGMA synchronous = NORMAL',
  'PRAGMA busy_timeout = 5000',
  'PRAGMA foreign_keys = ON',
  'PRAGMA temp_store = MEMORY',
  'PRAGMA cache_size = -16000',
] as const;

const closeQuietly = (db: OpSqliteDatabaseLike): void => {
  try {
    db.close();
  } catch {
    return;
  }
};

export const openOpSqliteDatabase = (
  db: OpSqliteDatabaseLike,
  options?: OpenExpoDatabaseOptions,
): SqliteDatabase => {
  try {
    const sqlite = opSqliteAsExpo(db);
    MOBILE_PRAGMAS.forEach((pragma) => {
      sqlite.execSync(pragma);
    });
    return openExpoDatabase(sqlite, options);
  } catch (error) {
    closeQuietly(db);
    throw error;
  }
};
