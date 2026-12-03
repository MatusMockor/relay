import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createExpoTestStore } from '../support/expo-test-database';
import { walkImportGraph } from '../support/import-graph';
import { createTestStore } from '../support/test-database';
import { defineUnitOfWorkScopeCases, type ScopeStore } from '../support/unit-of-work-scope-cases';
import { repositoryRoundTrip } from '../support/repository-round-trip';
import { accountId, buildAccount } from '../support/fixtures';
import { LOCAL_USER_ID } from '../../src';

const EXPO_ENTRY = fileURLToPath(new URL('../../src/expo/index.ts', import.meta.url));
const FORBIDDEN_PACKAGES = [
  'better-sqlite3',
  'drizzle-orm/better-sqlite3',
  'drizzle-orm/better-sqlite3/migrator',
];

const isForbidden = (specifier: string): boolean =>
  specifier.startsWith('node:') ||
  FORBIDDEN_PACKAGES.some((name) => specifier === name || specifier.startsWith(`${name}/`));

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

describe('SqliteUnitOfWork on the expo driver', () => {
  defineUnitOfWorkScopeCases(() => createExpoTestStore(), { explicitScope: true });

  it('keeps earlier writes when the work recovers from a failed statement', async () => {
    const ids = await withStore(createExpoTestStore, async (store) => {
      await store.unitOfWork.run(async (repositories) => {
        await repositories.accounts.create(buildAccount());
        await expect(
          repositories.accounts.create(buildAccount({ id: accountId('acc-2') })),
        ).rejects.toThrow();
        await repositories.accounts.create(
          buildAccount({ id: accountId('acc-3'), email: 'c@firma.sk' }),
        );
      });
      return (await store.repositories.accounts.listByUser(LOCAL_USER_ID)).map(({ id }) => id);
    });

    expect(ids).toEqual(['acc-1', 'acc-3']);
  });
});

describe('expo driver repositories', () => {
  it('returns the same values as the better-sqlite3 driver', async () => {
    const expo = await withStore(createExpoTestStore, repositoryRoundTrip);
    const better = await withStore(() => createTestStore(), repositoryRoundTrip);

    expect(expo.updatedAccount).toMatchObject({ id: 'acc-1', syncIntervalSeconds: 60 });
    expect(expo.reorderedAccounts).toBe(1);
    expect(expo.accounts.map(({ id }) => id)).toEqual(['acc-1']);
    expect(expo.inbox.items.map(({ id }) => id)).toEqual(['thr-1']);
    expect(expo.search.items.map(({ id }) => id)).toEqual(['thr-1']);
    expect(expo.messages).toHaveLength(2);
    expect(expo.tasks.items).toHaveLength(1);
    expect(expo.settingsReplaced).toBe(true);
    expect(expo.staleSettingsReplaced).toBe(false);
    expect(expo).toEqual(better);
  });
});

describe('@relay/store-sqlite/expo', () => {
  it('has no node-only imports', () => {
    const graph = walkImportGraph(EXPO_ENTRY);

    expect(graph.unresolved).toEqual([]);
    expect(graph.files.some((file) => file.endsWith('database/migrate-bundled.ts'))).toBe(true);
    expect(graph.bareSpecifiers).toContain('drizzle-orm/expo-sqlite/driver');
    expect(graph.bareSpecifiers.filter(isForbidden)).toEqual([]);
  });
});
