import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type NodeSqliteDatabase,
  openDatabase,
  type OpenDatabaseOptions,
  SqliteUnitOfWork,
} from '../src';

const opened: NodeSqliteDatabase[] = [];

const open = (options: OpenDatabaseOptions = {}): NodeSqliteDatabase => {
  const database = openDatabase(':memory:', options);
  opened.push(database);
  return database;
};

const exposesOpenTransaction = (database: NodeSqliteDatabase): Promise<boolean> =>
  new SqliteUnitOfWork(database).run(() =>
    Promise.resolve(database.transactions.current() !== null),
  );

describe('transaction scope selection', () => {
  afterEach(() => {
    opened.splice(0).forEach((database) => {
      database.close();
    });
    vi.unstubAllEnvs();
  });

  it('defaults to the async-local scope', async () => {
    vi.stubEnv('RELAY_SQLITE_TX_SCOPE', undefined);

    expect(await exposesOpenTransaction(open())).toBe(true);
  });

  it('reads the scope from RELAY_SQLITE_TX_SCOPE', async () => {
    vi.stubEnv('RELAY_SQLITE_TX_SCOPE', 'explicit');

    expect(await exposesOpenTransaction(open())).toBe(false);
  });

  it('prefers the transactionScope option over the environment', async () => {
    vi.stubEnv('RELAY_SQLITE_TX_SCOPE', 'explicit');

    expect(await exposesOpenTransaction(open({ transactionScope: 'async-local' }))).toBe(true);
  });

  it('rejects an unknown scope in the environment', () => {
    vi.stubEnv('RELAY_SQLITE_TX_SCOPE', 'thread-local');

    expect(() => open()).toThrow('RELAY_SQLITE_TX_SCOPE must be one of async-local, explicit');
  });
});
