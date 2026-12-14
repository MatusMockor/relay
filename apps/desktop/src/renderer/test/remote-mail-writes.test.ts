import { AccountIdSchema, MailboxIdSchema } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { useRemoteClient } from './support/remote-client';

describe('RemoteMailClient writes', () => {
  const harness = useRemoteClient();

  it('asks the server to sync now for one or all accounts, also for a folder refresh', async () => {
    harness.server().handle('sync.now', () => ({ body: { accepted: true } }));
    const remote = harness.connect();
    await remote.syncNow();
    await remote.syncNow(AccountIdSchema.parse('acc-1'));
    await remote.refreshFolder({ role: 'inbox' });
    await remote.refreshFolder({ role: 'sent', accountIds: [AccountIdSchema.parse('acc-2')] });
    expect(
      harness
        .server()
        .requests.filter((item) => item.key === 'sync.now')
        .map((item) => item.body),
    ).toEqual([{}, { accountId: 'acc-1' }, {}, { accountId: 'acc-2' }]);
    expect(harness.server().requests.at(-1)).toMatchObject({ method: 'POST', url: '/sync' });
  });

  it('saves the account order on the server', async () => {
    harness.server().handle('accounts.reorder', () => ({ body: [] }));
    await harness
      .connect()
      .reorderAccounts([AccountIdSchema.parse('acc-2'), AccountIdSchema.parse('acc-1')]);
    expect(harness.server().requests.at(-1)).toMatchObject({
      key: 'accounts.reorder',
      method: 'PUT',
      url: '/accounts/order',
      authorization: 'Bearer access-1',
      body: { accountIds: ['acc-2', 'acc-1'] },
    });
  });

  it('marks a whole folder read on the server', async () => {
    harness.server().handle('threads.markFolderRead', () => ({ body: { count: 4 } }));
    const result = await harness.connect().markFolderRead({
      view: 'mailbox',
      mailboxId: MailboxIdSchema.parse('mbx-alfa'),
    });
    expect(result).toEqual({ count: 4 });
    expect(harness.server().requests.at(-1)).toMatchObject({
      key: 'threads.markFolderRead',
      method: 'POST',
      url: '/threads/mark-read',
      authorization: 'Bearer access-1',
      body: { view: 'mailbox', mailboxId: 'mbx-alfa' },
    });
  });
});
