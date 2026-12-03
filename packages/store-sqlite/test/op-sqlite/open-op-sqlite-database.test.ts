import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
    };
    database.close();

    expect(values).toEqual({
      journalMode: { journal_mode: 'wal' },
      synchronous: { synchronous: 1 },
      busyTimeout: { timeout: 5000 },
      foreignKeys: { foreign_keys: 1 },
    });
  });
});
