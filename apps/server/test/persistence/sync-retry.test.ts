import { NotFoundError, type SyncRetry } from '@relay/engine';
import { describe, expect, it } from 'vitest';
import { at, newId, type SeededAccount, seedAccount, seedThread } from './support/fixtures';
import { usePgTestContext } from './support/pg-test-context';

const retryOf = (seeded: SeededAccount, overrides: Partial<SyncRetry> = {}): SyncRetry => ({
  accountId: seeded.account.id,
  mailboxId: seeded.mailboxes.inbox.id,
  kind: 'message',
  uidValidity: 7,
  uid: 42,
  messageId: null,
  retries: 1,
  passes: 0,
  reason: 'IMAP read failed',
  updatedAt: at(1),
  ...overrides,
});

describe('PgSyncRetryRepository', () => {
  const context = usePgTestContext();

  it('records, lists and replaces retry entries', async () => {
    const seeded = await seedAccount(context.repositories);
    const { syncRetries } = context.repositories;
    const messageId = newId('message');
    await syncRetries.record(retryOf(seeded, { uid: 50 }));
    await syncRetries.record(retryOf(seeded, { kind: 'calendar', messageId }));
    await syncRetries.record(retryOf(seeded));
    await syncRetries.record(retryOf(seeded, { retries: 2, reason: 'again', updatedAt: at(2) }));
    await syncRetries.record(retryOf(seeded, { uid: 60, uidValidity: 8 }));

    const listed = await syncRetries.list(seeded.mailboxes.inbox.id, 7);

    expect(listed.map((entry) => [entry.uid, entry.kind, entry.retries])).toEqual([
      [42, 'calendar', 1],
      [42, 'message', 2],
      [50, 'message', 1],
    ]);
    expect(listed[0]).toEqual(retryOf(seeded, { kind: 'calendar', messageId }));
    expect(listed[1]).toMatchObject({ reason: 'again', updatedAt: at(2) });
  });

  it('counts passes, removes entries and clears a mailbox', async () => {
    const seeded = await seedAccount(context.repositories);
    const { syncRetries } = context.repositories;
    const inbox = seeded.mailboxes.inbox.id;
    await syncRetries.record(retryOf(seeded, { passes: 3 }));
    await syncRetries.record(retryOf(seeded, { kind: 'calendar' }));
    await syncRetries.record(retryOf(seeded, { uid: 43 }));
    await syncRetries.record(retryOf(seeded, { mailboxId: seeded.mailboxes.sent.id }));

    await syncRetries.countPass(inbox);
    await syncRetries.remove(inbox, 'message', [43, 99]);
    await syncRetries.remove(inbox, 'message', []);

    expect(
      (await syncRetries.list(inbox, 7)).map((entry) => [entry.uid, entry.kind, entry.passes]),
    ).toEqual([
      [42, 'calendar', 1],
      [42, 'message', 4],
    ]);

    await syncRetries.clear(inbox);

    await expect(syncRetries.list(inbox, 7)).resolves.toEqual([]);
    await expect(syncRetries.list(seeded.mailboxes.sent.id, 7)).resolves.toMatchObject([
      { passes: 0 },
    ]);
  });

  it('rejects an entry for a mailbox of another account', async () => {
    const seeded = await seedAccount(context.repositories);
    const stranger = await seedAccount(context.repositories);

    await expect(
      context.repositories.syncRetries.record(
        retryOf(seeded, { mailboxId: stranger.mailboxes.inbox.id }),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deletes the retries with their mailbox', async () => {
    const seeded = await seedAccount(context.repositories);
    const { syncRetries, mailboxes } = context.repositories;
    await syncRetries.record(retryOf(seeded));
    await syncRetries.record(retryOf(seeded, { mailboxId: seeded.mailboxes.sent.id }));

    await mailboxes.deleteMissing(seeded.account.id, ['INBOX']);

    await expect(syncRetries.list(seeded.mailboxes.sent.id, 7)).resolves.toEqual([]);
    await expect(syncRetries.list(seeded.mailboxes.inbox.id, 7)).resolves.toHaveLength(1);
  });

  it('drops entries with their account', async () => {
    const seeded = await seedAccount(context.repositories);
    await context.repositories.syncRetries.record(retryOf(seeded));

    await context.repositories.accounts.delete(seeded.user.id, seeded.account.id);

    await expect(
      context.repositories.syncRetries.list(seeded.mailboxes.inbox.id, 7),
    ).resolves.toEqual([]);
  });
});

describe('PgMessageRepository.claimInviteGate', () => {
  const context = usePgTestContext();

  it('claims the invite gate once', async () => {
    const seeded = await seedAccount(context.repositories);
    const { message } = await seedThread(context.repositories, seeded);
    const { messages } = context.repositories;

    await expect(messages.claimInviteGate(message.id, at(1))).resolves.toBe(true);
    await expect(messages.claimInviteGate(message.id, at(2))).resolves.toBe(false);
    await expect(messages.claimInviteGate(newId('message'), at(1))).resolves.toBe(false);
  });
});
