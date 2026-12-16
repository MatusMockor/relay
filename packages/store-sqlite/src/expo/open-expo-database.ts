// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./expo-sqlite-module.d.ts" />
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';
import { explicitTransactionScope } from '../database/explicit-transaction-scope';
import type { QueueStall, QueueStallOptions } from '../database/queue-stall';
import { SerialQueue } from '../database/serial-queue';
import type { RelayDb, SqliteDatabase } from '../database/sqlite-database';
import { ExpoSqliteClient } from './expo-sqlite-client';
import type { ExpoSqliteLike } from './expo-sqlite-like';

export interface OpenExpoDatabaseOptions {
  readonly onQueueStall?: (stall: QueueStall) => void;
  readonly stallAfterMs?: number;
}

const stallOptions = (options: OpenExpoDatabaseOptions): QueueStallOptions | undefined => {
  if (options.onQueueStall === undefined) {
    return undefined;
  }
  return { onStall: options.onQueueStall, stallAfterMs: options.stallAfterMs };
};

const optimizeQuietly = (sqlite: ExpoSqliteLike): void => {
  try {
    sqlite.execSync('PRAGMA optimize');
  } catch {
    return;
  }
};

export const openExpoDatabase = (
  sqlite: ExpoSqliteLike,
  options: OpenExpoDatabaseOptions = {},
): SqliteDatabase => {
  sqlite.execSync('PRAGMA foreign_keys = ON');
  const client = new ExpoSqliteClient(sqlite);
  const db: RelayDb = drizzle(sqlite);
  return {
    client,
    db,
    queue: new SerialQueue(stallOptions(options)),
    transactions: explicitTransactionScope(),
    close: () => {
      optimizeQuietly(sqlite);
      client.close();
    },
  };
};
