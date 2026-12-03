import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import { explicitTransactionScope } from '../database/explicit-transaction-scope';
import { SerialQueue } from '../database/serial-queue';
import type { RelayDb, SqliteDatabase } from '../database/sqlite-database';
import { ExpoSqliteClient } from './expo-sqlite-client';
import type { ExpoSqliteLike } from './expo-sqlite-like';

export const openExpoDatabase = (sqlite: ExpoSqliteLike): SqliteDatabase => {
  sqlite.execSync('PRAGMA foreign_keys = ON');
  const client = new ExpoSqliteClient(sqlite);
  const db: RelayDb = drizzle(sqlite);
  return {
    client,
    db,
    queue: new SerialQueue(),
    transactions: explicitTransactionScope(),
    close: () => {
      client.close();
    },
  };
};
