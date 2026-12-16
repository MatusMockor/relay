import type { Repositories } from '@relay/engine';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { LOCAL_USER_ID, type SqliteDatabase, type SqliteUnitOfWork } from '../../src';
import { createDeferred, nextTick } from './deferred';
import { accountId, buildAccount, buildMailbox } from './fixtures';

export interface ScopeStore {
  readonly database: SqliteDatabase;
  readonly repositories: Repositories;
  readonly unitOfWork: SqliteUnitOfWork;
}

export interface ScopeCaseOptions {
  readonly explicitScope: boolean;
}

const accountIds = async (store: ScopeStore): Promise<string[]> =>
  (await store.repositories.accounts.listByUser(LOCAL_USER_ID)).map((account) => account.id);

export const defineUnitOfWorkScopeCases = (
  createStore: () => ScopeStore,
  options: ScopeCaseOptions,
): void => {
  let store: ScopeStore;

  beforeEach(() => {
    store = createStore();
  });

  afterEach(() => {
    store.database.close();
  });

  it('commits writes made through the transaction repositories', async () => {
    await store.unitOfWork.run(async (repositories) => {
      const account = await repositories.accounts.create(buildAccount());
      await repositories.mailboxes.upsertMany(account.id, [buildMailbox()]);
    });

    expect(await accountIds(store)).toEqual(['acc-1']);
    expect(await store.repositories.mailboxes.listForSync(accountId('acc-1'))).toHaveLength(1);
  });

  it('rolls back every write when work rejects', async () => {
    await expect(
      store.unitOfWork.run(async (repositories) => {
        await repositories.accounts.create(buildAccount());
        await nextTick();
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');

    expect(await store.repositories.accounts.listByUser(LOCAL_USER_ID)).toEqual([]);
    expect(store.database.client.inTransaction).toBe(false);
  });

  it('keeps an outside write out of a rolled back transaction', async () => {
    const release = createDeferred();
    const unit = store.unitOfWork.run(async (repositories) => {
      await repositories.accounts.create(buildAccount());
      await release.promise;
      throw new Error('rollback');
    });
    await nextTick();
    const outside = store.repositories.accounts.create(
      buildAccount({ id: accountId('acc-2'), email: 'b@firma.sk' }),
    );

    await nextTick();
    release.resolve();
    await expect(unit).rejects.toThrow('rollback');
    await outside;

    expect(await accountIds(store)).toEqual(['acc-2']);
  });

  it('runs outside operations after the transaction commits', async () => {
    const release = createDeferred();
    const order: string[] = [];
    const unit = store.unitOfWork.run(async (repositories) => {
      await repositories.accounts.create(buildAccount());
      await release.promise;
      order.push('inside');
    });
    await nextTick();
    const outside = store.repositories.accounts
      .create(buildAccount({ id: accountId('acc-2'), email: 'b@firma.sk' }))
      .then(() => {
        order.push('outside');
      });

    await nextTick();
    expect(order).toEqual([]);
    release.resolve();
    await Promise.all([unit, outside]);

    expect(order).toEqual(['inside', 'outside']);
    expect(await accountIds(store)).toEqual(['acc-1', 'acc-2']);
  });

  it('refuses transaction writes after SQLite rolled the unit back on its own', async () => {
    store.database.client.exec(
      "CREATE TEMP TRIGGER fail_mailboxes BEFORE INSERT ON mailboxes BEGIN SELECT RAISE(ROLLBACK, 'disk full'); END",
    );

    await expect(
      store.unitOfWork.run(async (repositories) => {
        await repositories.accounts.create(buildAccount());
        await repositories.mailboxes
          .upsertMany(accountId('acc-1'), [buildMailbox()])
          .catch(() => undefined);
        await repositories.accounts.create(
          buildAccount({ id: accountId('acc-2'), email: 'second@relay.test' }),
        );
      }),
    ).rejects.toThrow('The unit of work transaction was rolled back');

    expect(await accountIds(store)).toEqual([]);
  });

  it('batches root repository writes without deadlocking in either scope', async () => {
    let sawTransaction = false;
    await store.unitOfWork.runBatch(async () => {
      sawTransaction = store.database.client.inTransaction;
      await store.repositories.accounts.create(buildAccount());
      await store.unitOfWork.run(async (repositories) => {
        await repositories.mailboxes.upsertMany(accountId('acc-1'), [buildMailbox()]);
      });
    });

    expect(sawTransaction).toBe(!options.explicitScope);
    expect(await accountIds(store)).toEqual(['acc-1']);
    expect(await store.repositories.mailboxes.listForSync(accountId('acc-1'))).toHaveLength(1);
  });

  it.skipIf(!options.explicitScope)(
    'does not expose the transaction to concurrent callers',
    async () => {
      const seen = await store.unitOfWork.run(() =>
        Promise.resolve(store.database.transactions.current()),
      );

      expect(seen).toBeNull();
    },
  );
};
