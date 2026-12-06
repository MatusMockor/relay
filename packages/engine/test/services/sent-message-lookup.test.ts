import type { AccountId } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, messageHeader, seedAccount } from '../support/fixtures';
import { MemoryMailboxRepository } from '../support/memory/memory-mailbox-repository';
import { createTestEngine, USER_ID } from '../support/test-engine';

const setup = async () => {
  const engine = createTestEngine();
  const seeded = await seedAccount(engine);
  await engine.services.sync.syncAccount(USER_ID, seeded.account.id);
  const lookup = (messageIdHeader: string, accountId: AccountId = seeded.account.id) =>
    engine.services.compose.lookupSent(USER_ID, { accountId, messageIdHeader });
  return { engine, ...seeded, lookup };
};

describe('SentMessageLookup', () => {
  it('finds a sent copy by its own Message-ID', async () => {
    const { server, lookup } = await setup();
    deliverMail(server, 'Sent', { id: 'own' });

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'sent' });
    expect(server.relatedSearches).toEqual([
      { path: 'Sent', ids: [messageHeader('own')], options: { match: 'message-id' } },
    ]);
  });

  it('ignores a hit that only references the Message-ID', async () => {
    const { server, lookup } = await setup();
    server.looseRelatedSearch = true;
    deliverMail(server, 'Sent', { id: 'later', references: ['own'], inReplyTo: 'own' });

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'not_found' });
    expect(server.relatedSearches).toHaveLength(1);
  });

  it('reports not_found when Sent has no such mail', async () => {
    const { server, lookup } = await setup();
    deliverMail(server, 'Sent', { id: 'other' });

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'not_found' });
  });

  it('reports unknown without a Sent mailbox', async () => {
    const engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    server.mailboxes.delete('Sent');
    await engine.services.sync.syncAccount(USER_ID, account.id);

    expect(
      await engine.services.compose.lookupSent(USER_ID, {
        accountId: account.id,
        messageIdHeader: messageHeader('own'),
      }),
    ).toEqual({ status: 'unknown' });
  });

  it('reports unknown for a removed account', async () => {
    const { engine, account, lookup } = await setup();
    await engine.services.accounts.remove(USER_ID, account.id);

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'unknown' });
    expect(await lookup(messageHeader('own'), 'account_missing' as AccountId)).toEqual({
      status: 'unknown',
    });
  });

  it('reports unknown when the provider fails', async () => {
    const { server, lookup } = await setup();
    deliverMail(server, 'Sent', { id: 'own' });
    server.failSearchIn = 'Sent';

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'unknown' });

    server.failSearchIn = null;
    server.failConnect = 'Server is down';

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'unknown' });
  });

  it('reports unknown when the local mailbox lookup fails', async () => {
    const { engine, server, lookup } = await setup();
    deliverMail(server, 'Sent', { id: 'own' });
    const mailboxes = engine.repositories.mailboxes;
    expect(mailboxes).toBeInstanceOf(MemoryMailboxRepository);
    (mailboxes as MemoryMailboxRepository).failFindByRole = 'database is locked';

    expect(await lookup(messageHeader('own'))).toEqual({ status: 'unknown' });
  });
});
