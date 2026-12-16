import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { asyncLocalTransactionScope } from './async-local-transaction-scope';
import { BetterSqliteClient } from './better-sqlite-client';
import { explicitTransactionScope } from './explicit-transaction-scope';
import { SerialQueue } from './serial-queue';
import type { SqliteDatabase } from './sqlite-database';
import {
  type TransactionScope,
  type TransactionScopeKind,
  TransactionScopeKindSchema,
} from './transaction-scope';

export interface OpenDatabaseOptions {
  readonly readonly?: boolean;
  readonly busyTimeoutMs?: number;
  readonly transactionScope?: TransactionScopeKind;
}

export interface NodeSqliteDatabase extends SqliteDatabase {
  readonly sqlite: Database.Database;
  readonly db: BetterSQLite3Database;
}

const IN_MEMORY = ':memory:';
const DEFAULT_BUSY_TIMEOUT_MS = 5_000;
const DESKTOP_CACHE_SIZE_KB = -32_000;
const DESKTOP_MMAP_SIZE_BYTES = 268_435_456;
const DEFAULT_TRANSACTION_SCOPE: TransactionScopeKind = 'async-local';
const TRANSACTION_SCOPE_ENV = 'RELAY_SQLITE_TX_SCOPE';

const TRANSACTION_SCOPES: Readonly<Record<TransactionScopeKind, () => TransactionScope>> = {
  'async-local': asyncLocalTransactionScope,
  explicit: explicitTransactionScope,
};

export const resolveTransactionScopeKind = (
  requested?: TransactionScopeKind,
): TransactionScopeKind => {
  if (requested !== undefined) {
    return requested;
  }
  const configured = process.env[TRANSACTION_SCOPE_ENV];
  if (configured === undefined || configured === '') {
    return DEFAULT_TRANSACTION_SCOPE;
  }
  const parsed = TransactionScopeKindSchema.safeParse(configured);
  if (!parsed.success) {
    throw new Error(`${TRANSACTION_SCOPE_ENV} must be one of async-local, explicit`, {
      cause: parsed.error,
    });
  }
  return parsed.data;
};

const applyPragmas = (sqlite: Database.Database, path: string, options: OpenDatabaseOptions) => {
  sqlite.pragma(`busy_timeout = ${String(options.busyTimeoutMs ?? DEFAULT_BUSY_TIMEOUT_MS)}`);
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('temp_store = MEMORY');
  if (path === IN_MEMORY || options.readonly === true) {
    return;
  }
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma(`cache_size = ${String(DESKTOP_CACHE_SIZE_KB)}`);
  sqlite.pragma(`mmap_size = ${String(DESKTOP_MMAP_SIZE_BYTES)}`);
};

const optimizeQuietly = (sqlite: Database.Database, options: OpenDatabaseOptions): void => {
  if (options.readonly === true || !sqlite.open) {
    return;
  }
  try {
    sqlite.pragma('optimize');
  } catch {
    return;
  }
};

export const openDatabase = (
  path: string,
  options: OpenDatabaseOptions = {},
): NodeSqliteDatabase => {
  const transactions = TRANSACTION_SCOPES[resolveTransactionScopeKind(options.transactionScope)]();
  const sqlite = new Database(path, { readonly: options.readonly ?? false });
  applyPragmas(sqlite, path, options);
  const client = new BetterSqliteClient(sqlite);
  return {
    sqlite,
    client,
    db: drizzle({ client: sqlite }),
    queue: new SerialQueue(),
    transactions,
    close: () => {
      optimizeQuietly(sqlite, options);
      client.close();
    },
  };
};
