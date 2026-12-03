import { describe, expect, it } from 'vitest';
import { createSqliteRepositories, SqliteUnitOfWork } from '../../src';
import { bundledMigrations, migrateBundled } from '../../src/expo';
import {
  type OpSqliteDatabaseLike,
  opSqliteAsExpo,
  openOpSqliteDatabase,
} from '../../src/op-sqlite';
import { plainSnippet } from '../support/expo-test-database';
import { nodeOpSqlite } from '../support/node-op-sqlite';
import { repositoryRoundTrip } from '../support/repository-round-trip';
import { createTestStore } from '../support/test-database';
import { defineUnitOfWorkScopeCases, type ScopeStore } from '../support/unit-of-work-scope-cases';

interface CountingDatabase {
  readonly calls: string[];
  readonly database: OpSqliteDatabaseLike;
}

const createOpSqliteTestStore = (): ScopeStore => {
  const database = openOpSqliteDatabase(nodeOpSqlite(':memory:'));
  migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
  return {
    database,
    repositories: createSqliteRepositories(database),
    unitOfWork: new SqliteUnitOfWork(database),
  };
};

const withStore = async <Result>(
  create: () => ScopeStore,
  work: (store: ScopeStore) => Promise<Result>,
): Promise<Result> => {
  const store = create();
  try {
    return await work(store);
  } finally {
    store.database.close();
  }
};

const counting = (inner: OpSqliteDatabaseLike): CountingDatabase => {
  const calls: string[] = [];
  return {
    calls,
    database: {
      executeSync: (query, params) => {
        calls.push('executeSync');
        return inner.executeSync(query, params);
      },
      executeRawSync: (query, params) => {
        calls.push('executeRawSync');
        return inner.executeRawSync(query, params);
      },
      inTransaction: () => {
        calls.push('inTransaction');
        return inner.inTransaction?.() ?? false;
      },
      close: () => {
        calls.push('close');
        inner.close();
      },
    },
  };
};

describe('SqliteUnitOfWork on op-sqlite', () => {
  defineUnitOfWorkScopeCases(createOpSqliteTestStore, { explicitScope: true });
});

describe('opSqliteAsExpo', () => {
  it('round-trips repositories through op-sqlite', async () => {
    const opSqlite = await withStore(createOpSqliteTestStore, repositoryRoundTrip);
    const better = await withStore(() => createTestStore(), repositoryRoundTrip);

    expect(opSqlite.updatedAccount).toMatchObject({ id: 'acc-1', syncIntervalSeconds: 60 });
    expect(opSqlite.inbox.items.map(({ id }) => id)).toEqual(['thr-1']);
    expect(opSqlite.search.items.map(({ id }) => id)).toEqual(['thr-1']);
    expect(opSqlite.messages).toHaveLength(2);
    expect(opSqlite.tasks.items).toHaveLength(1);
    expect(opSqlite).toEqual(better);
  });

  it('binds booleans as integers and returns blobs as Uint8Array', () => {
    const sqlite = opSqliteAsExpo(nodeOpSqlite(':memory:'));
    sqlite.execSync('create table probes (id integer primary key, flag integer, data blob)');
    const insert = sqlite.prepareSync('insert into probes (flag, data) values (?, ?)');

    insert.executeSync([true, new Uint8Array([1, 2, 3])]);
    const second = insert.executeSync([false, null]);
    const select = sqlite.prepareSync('select flag, data from probes order by id');
    const rows = select.executeSync([]).getAllSync();
    const rawRows = select.executeForRawResultSync([]).getAllSync();
    sqlite.closeSync();

    expect(second.changes).toBe(1);
    expect(second.lastInsertRowId).toBe(2);
    expect(rows).toStrictEqual([
      { flag: 1, data: new Uint8Array([1, 2, 3]) },
      { flag: 0, data: null },
    ]);
    expect(rawRows).toStrictEqual([
      [1, new Uint8Array([1, 2, 3])],
      [0, null],
    ]);
  });

  it('rejects named parameters', () => {
    const sqlite = opSqliteAsExpo(nodeOpSqlite(':memory:'));
    const statement = sqlite.prepareSync('select :id as id');

    expect(() => statement.executeSync({ id: 1 })).toThrow(
      'Named SQLite parameters are not supported',
    );
    expect(() => statement.executeForRawResultSync({ id: 1 })).toThrow(TypeError);
    sqlite.closeSync();
  });

  it('holds no prepared statement between calls', () => {
    const { calls, database } = counting(nodeOpSqlite(':memory:'));
    const statement = opSqliteAsExpo(database).prepareSync('select ? as value');

    const values = Array.from({ length: 1000 }, (_, index) =>
      statement.executeSync([index]).getFirstSync(),
    );

    expect(calls).toHaveLength(1000);
    expect(new Set(calls)).toEqual(new Set(['executeSync']));
    expect(values.at(-1)).toEqual({ value: 999 });
  });

  it('refuses a database without inTransaction', () => {
    const inner = nodeOpSqlite(':memory:');
    const withoutInTransaction: OpSqliteDatabaseLike = {
      executeSync: (query, params) => inner.executeSync(query, params),
      executeRawSync: (query, params) => inner.executeRawSync(query, params),
      close: () => {
        inner.close();
      },
    };

    expect(() => opSqliteAsExpo(withoutInTransaction)).toThrow(TypeError);
    inner.close();
  });
});
