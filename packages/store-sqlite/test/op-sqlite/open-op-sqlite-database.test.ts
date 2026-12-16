import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { OpSqliteDatabaseLike } from '../../src/op-sqlite/op-sqlite-database-like';
import { openOpSqliteDatabase } from '../../src/op-sqlite';
import { nodeOpSqlite } from '../support/node-op-sqlite';
import {
  createTempDirectory,
  type TempDirectory,
  tempDatabasePath,
} from '../support/test-database';

describe('openOpSqliteDatabase', () => {
  let directory: TempDirectory;

  beforeEach(() => {
    directory = createTempDirectory();
  });

  afterEach(() => {
    directory.remove();
  });

  it('applies the mobile pragmas to a file database', () => {
    const sqlite = nodeOpSqlite(tempDatabasePath(directory));
    const database = openOpSqliteDatabase(sqlite);
    const pragma = (name: string): unknown => sqlite.executeSync(`PRAGMA ${name}`).rows[0];

    const values = {
      journalMode: pragma('journal_mode'),
      synchronous: pragma('synchronous'),
      busyTimeout: pragma('busy_timeout'),
      foreignKeys: pragma('foreign_keys'),
      tempStore: pragma('temp_store'),
      cacheSize: pragma('cache_size'),
    };
    database.close();

    expect(values).toEqual({
      journalMode: { journal_mode: 'wal' },
      synchronous: { synchronous: 1 },
      busyTimeout: { timeout: 5000 },
      foreignKeys: { foreign_keys: 1 },
      tempStore: { temp_store: 2 },
      cacheSize: { cache_size: -16000 },
    });
  });

  it('closes the native handle and keeps the original error when setup fails', () => {
    const native = nodeOpSqlite(tempDatabasePath(directory));
    let closes = 0;
    const corrupt: OpSqliteDatabaseLike = {
      executeSync: (query, params) => {
        if (query.startsWith('PRAGMA journal_mode')) {
          return native.executeSync('select * from a_file_that_is_not_a_database');
        }
        return native.executeSync(query, params);
      },
      executeRawSync: (query, params) => native.executeRawSync(query, params),
      inTransaction: () => native.inTransaction?.() ?? false,
      close: () => {
        closes += 1;
        native.close();
        JSON.parse('{');
      },
    };

    expect(() => openOpSqliteDatabase(corrupt)).toThrow(/a_file_that_is_not_a_database/);
    expect(closes).toBe(1);
  });
});
