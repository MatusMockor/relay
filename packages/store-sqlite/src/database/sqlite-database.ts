import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { SerialQueue } from './serial-queue';
import type { SqliteClient } from './sqlite-client';
import type { TransactionScope } from './transaction-scope';

export interface SqliteRunResult {
  readonly changes: number;
}

export type RelayDb = BaseSQLiteDatabase<'sync', SqliteRunResult>;

export interface SqliteDatabase {
  readonly client: SqliteClient;
  readonly db: RelayDb;
  readonly queue: SerialQueue;
  readonly transactions: TransactionScope;
  close(): void;
}
