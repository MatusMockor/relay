import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSqliteRepositories, LOCAL_USER_ID, SqliteUnitOfWork } from '../src';
import type { QueueStall } from '../src/database/queue-stall';
import { SerialQueue } from '../src/database/serial-queue';
import { bundledMigrations, migrateBundled, openExpoDatabase } from '../src/expo';
import { createDeferred } from './support/deferred';
import { plainSnippet } from './support/expo-test-database';
import { accountId, buildAccount } from './support/fixtures';
import { nodeExpoSqlite } from './support/node-expo-sqlite';

const STALL_AFTER_MS = 50;

const watchedQueue = (): { readonly queue: SerialQueue; readonly stalls: QueueStall[] } => {
  const stalls: QueueStall[] = [];
  const queue = new SerialQueue({
    onStall: (stall) => stalls.push(stall),
    stallAfterMs: STALL_AFTER_MS,
  });
  return { queue, stalls };
};

const flushMicrotasks = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

describe('SerialQueue stall watchdog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports an operation waiting behind an open unit of work after the threshold', async () => {
    const { queue, stalls } = watchedQueue();
    const release = createDeferred();
    const unit = queue.enqueue(() => release.promise, 'unit-of-work');
    const operation = queue.enqueue(() => 'done');
    await flushMicrotasks();

    vi.advanceTimersByTime(STALL_AFTER_MS - 1);
    expect(stalls).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(stalls).toHaveLength(1);
    expect(stalls[0]).toMatchObject({ waiting: 1, waiterKind: 'operation' });
    expect(stalls[0]?.heldMs).toBeGreaterThanOrEqual(STALL_AFTER_MS);
    expect(stalls[0]?.waiterStack).toContain('queue-stall-watchdog.test');

    release.resolve();
    await expect(unit).resolves.toBeUndefined();
    await expect(operation).resolves.toBe('done');
  });

  it('reports once per unit of work with several waiters', async () => {
    const { queue, stalls } = watchedQueue();
    const release = createDeferred();
    const unit = queue.enqueue(() => release.promise, 'unit-of-work');
    const waiters = [queue.enqueue(() => 1), queue.enqueue(() => 2), queue.enqueue(() => 3)];
    await flushMicrotasks();

    vi.advanceTimersByTime(STALL_AFTER_MS * 4);

    expect(stalls).toHaveLength(1);
    expect(stalls[0]).toMatchObject({ waiting: 3, waiterKind: 'operation' });
    release.resolve();
    await unit;
    await expect(Promise.all(waiters)).resolves.toEqual([1, 2, 3]);
  });

  it('does not report when the unit of work finishes in time', async () => {
    const { queue, stalls } = watchedQueue();
    const release = createDeferred();
    const unit = queue.enqueue(() => release.promise, 'unit-of-work');
    const operation = queue.enqueue(() => 'done');
    await flushMicrotasks();

    vi.advanceTimersByTime(STALL_AFTER_MS - 1);
    release.resolve();
    await unit;
    await expect(operation).resolves.toBe('done');
    vi.advanceTimersByTime(STALL_AFTER_MS * 4);

    expect(stalls).toEqual([]);
  });

  it('does not report waiters behind a plain operation', async () => {
    const { queue, stalls } = watchedQueue();
    const release = createDeferred();
    const running = queue.enqueue(() => release.promise);
    const waiter = queue.enqueue(() => 'done', 'unit-of-work');
    await flushMicrotasks();

    vi.advanceTimersByTime(STALL_AFTER_MS * 4);

    expect(stalls).toEqual([]);
    release.resolve();
    await running;
    await expect(waiter).resolves.toBe('done');
  });

  it('re-arms for the next unit of work after an earlier one finishes in time', async () => {
    const { queue, stalls } = watchedQueue();
    const releaseFirst = createDeferred();
    const releaseSecond = createDeferred();
    const first = queue.enqueue(() => releaseFirst.promise, 'unit-of-work');
    const second = queue.enqueue(() => releaseSecond.promise, 'unit-of-work');
    const operation = queue.enqueue(() => 'done');
    await flushMicrotasks();

    vi.advanceTimersByTime(10);
    releaseFirst.resolve();
    await first;
    await flushMicrotasks();
    vi.advanceTimersByTime(STALL_AFTER_MS - 1);
    expect(stalls).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(stalls).toHaveLength(1);
    expect(stalls[0]).toMatchObject({
      heldMs: STALL_AFTER_MS,
      waiting: 1,
      waiterKind: 'operation',
    });
    expect(stalls[0]?.waiterStack).toContain('queue-stall-watchdog.test');
    releaseSecond.resolve();
    await second;
    await expect(operation).resolves.toBe('done');
  });

  it('drops a failing stall callback and keeps the queue working', async () => {
    let calls = 0;
    const queue = new SerialQueue({
      onStall: () => {
        calls += 1;
        JSON.parse('');
      },
      stallAfterMs: STALL_AFTER_MS,
    });
    const release = createDeferred();
    const unit = queue.enqueue(() => release.promise, 'unit-of-work');
    const operation = queue.enqueue(() => 'done');
    await flushMicrotasks();

    expect(() => vi.advanceTimersByTime(STALL_AFTER_MS)).not.toThrow();

    expect(calls).toBe(1);
    release.resolve();
    await unit;
    await expect(operation).resolves.toBe('done');
    await expect(queue.enqueue(() => 'after')).resolves.toBe('after');
  });

  it('reports the global repository deadlock pattern', async () => {
    const stalls: QueueStall[] = [];
    const database = openExpoDatabase(nodeExpoSqlite(':memory:'), {
      onQueueStall: (stall) => stalls.push(stall),
      stallAfterMs: STALL_AFTER_MS,
    });
    migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
    const repositories = createSqliteRepositories(database);
    const unitOfWork = new SqliteUnitOfWork(database);
    const release = createDeferred();
    const entered = createDeferred();

    const unit = unitOfWork.run(async (scoped) => {
      await scoped.accounts.create(buildAccount());
      entered.resolve();
      await release.promise;
    });
    await entered.promise;
    const globalWrite = repositories.accounts.create(
      buildAccount({ id: accountId('acc-2'), email: 'druhy@firma.sk' }),
    );
    vi.advanceTimersByTime(STALL_AFTER_MS);

    expect(stalls).toHaveLength(1);
    expect(stalls[0]?.waiterKind).toBe('operation');
    expect(stalls[0]?.waiterStack).toContain('queue-stall-watchdog.test');
    release.resolve();
    await unit;
    await globalWrite;
    const ids = (await repositories.accounts.listByUser(LOCAL_USER_ID)).map(({ id }) => id);
    expect(ids).toEqual(['acc-1', 'acc-2']);
    database.close();
  });
});
