import { createSqliteLocalStore, LOCAL_USER_ID, migrateBundled } from '@relay/store-sqlite/expo';
import { bundledMigrations } from '@relay/store-sqlite/expo';
import { nodeOpSqlite } from '@relay/store-sqlite/testing';
import { openWorkerDatabase } from '../open-worker-database';
import { readOpSqliteProxy } from '../op-sqlite-proxy';

const PROXY_GLOBAL = '__OPSQLiteProxy';

const plainSnippet = (text: string | null, html: string | null): string => text ?? html ?? '';

describe('op-sqlite proxy', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, PROXY_GLOBAL);
  });

  it('returns null when the proxy is missing', () => {
    expect(readOpSqliteProxy({})).toBeNull();
    expect(readOpSqliteProxy()).toBeNull();
  });

  it('rejects a proxy without open', () => {
    expect(readOpSqliteProxy({ [PROXY_GLOBAL]: { openDatabase: () => undefined } })).toBeNull();
    expect(readOpSqliteProxy({ [PROXY_GLOBAL]: 'proxy' })).toBeNull();
  });

  it('rejects a handle with the wrong shape', () => {
    const proxy = readOpSqliteProxy({
      [PROXY_GLOBAL]: { open: () => ({ executeSync: () => undefined, close: () => undefined }) },
    });

    expect(proxy).not.toBeNull();
    expect(() => proxy?.open({ name: 'relay.sqlite' })).toThrow(TypeError);
  });

  it('fails the worker database open when the proxy is missing', () => {
    expect(() => openWorkerDatabase(() => undefined)).toThrow(/op-sqlite/);
  });

  it('opens the store through the proxy', async () => {
    const opened: string[] = [];
    Reflect.set(globalThis, PROXY_GLOBAL, {
      open: ({ name }: { name: string }) => {
        opened.push(name);
        return nodeOpSqlite(':memory:');
      },
    });

    const database = openWorkerDatabase(() => undefined);
    migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
    const store = createSqliteLocalStore(database);

    expect(opened).toEqual(['relay.sqlite']);
    expect(await store.repositories.accounts.listByUser(LOCAL_USER_ID)).toEqual([]);
    store.close();
  });
});
