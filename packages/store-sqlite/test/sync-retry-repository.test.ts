import type { SyncRetry } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_USER_ID } from '../src';
import { messageId } from './support/fixtures';
import { seedAccount, type SeededAccount } from './support/seed';
import { createTestStore, type TestStore } from './support/test-database';

describe('SqliteSyncRetryRepository', () => {
  let store: TestStore;
  let seeded: SeededAccount;

  beforeEach(async () => {
    store = createTestStore();
    seeded = await seedAccount(store.repositories);
  });

  afterEach(() => {
    store.database.close();
  });

  const retry = (overrides: Partial<SyncRetry> = {}): SyncRetry => ({
    accountId: seeded.account.id,
    mailboxId: seeded.inbox.id,
    kind: 'message',
    uidValidity: 7,
    uid: 42,
    messageId: null,
    retries: 1,
    passes: 0,
    reason: 'IMAP read failed',
    updatedAt: '2026-12-05T10:00:00.000Z',
    ...overrides,
  });

  it('records, lists and replaces retry entries', async () => {
    const { syncRetries } = store.repositories;
    await syncRetries.record(retry({ uid: 50 }));
    await syncRetries.record(retry({ kind: 'calendar', messageId: messageId('msg-1') }));
    await syncRetries.record(retry());
    await syncRetries.record(retry({ retries: 2, reason: 'again' }));
    await syncRetries.record(retry({ uid: 60, uidValidity: 8 }));

    const listed = await syncRetries.list(seeded.inbox.id, 7);

    expect(listed.map((entry) => [entry.uid, entry.kind, entry.retries])).toEqual([
      [42, 'calendar', 1],
      [42, 'message', 2],
      [50, 'message', 1],
    ]);
    expect(listed[0]).toEqual(retry({ kind: 'calendar', messageId: messageId('msg-1') }));
    expect(listed[1]?.reason).toBe('again');
  });

  it('counts a pass for every entry of the mailbox', async () => {
    const { syncRetries } = store.repositories;
    await syncRetries.record(retry({ passes: 3 }));
    await syncRetries.record(retry({ mailboxId: seeded.sent.id }));

    await syncRetries.countPass(seeded.inbox.id);
    await syncRetries.countPass(seeded.inbox.id);

    expect((await syncRetries.list(seeded.inbox.id, 7)).map((entry) => entry.passes)).toEqual([5]);
    expect((await syncRetries.list(seeded.sent.id, 7)).map((entry) => entry.passes)).toEqual([0]);
  });

  it('removes entries by kind and uid and clears a mailbox', async () => {
    const { syncRetries } = store.repositories;
    await syncRetries.record(retry());
    await syncRetries.record(retry({ kind: 'calendar' }));
    await syncRetries.record(retry({ uid: 43 }));
    await syncRetries.record(retry({ mailboxId: seeded.sent.id }));

    await syncRetries.remove(seeded.inbox.id, 'message', [42, 99]);
    await syncRetries.remove(seeded.inbox.id, 'message', []);

    expect(
      (await syncRetries.list(seeded.inbox.id, 7)).map((entry) => [entry.uid, entry.kind]),
    ).toEqual([
      [42, 'calendar'],
      [43, 'message'],
    ]);

    await syncRetries.clear(seeded.inbox.id);

    expect(await syncRetries.list(seeded.inbox.id, 7)).toEqual([]);
    expect(await syncRetries.list(seeded.sent.id, 7)).toHaveLength(1);
  });

  it('drops entries with their account', async () => {
    const { syncRetries, accounts } = store.repositories;
    await syncRetries.record(retry());

    await accounts.delete(LOCAL_USER_ID, seeded.account.id);

    expect(await syncRetries.list(seeded.inbox.id, 7)).toEqual([]);
  });
});
