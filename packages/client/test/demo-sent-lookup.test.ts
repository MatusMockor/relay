import { createDemoMailClient } from '@relay/client/demo';
import type { AccountId, DraftContent } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const CHOSEN = '<chosen-1@relay.test>';

const setup = async () => {
  const client = createDemoMailClient();
  const [account, other] = await client.listAccounts();
  expect(account).toBeDefined();
  expect(other).toBeDefined();
  const draft = (accountId: AccountId): DraftContent => ({
    accountId,
    to: [{ name: null, email: 'jana@relay.test' }],
    cc: [],
    bcc: [],
    subject: 'Zápisnica',
    body: 'Posielam zápisnicu.',
    inReplyToThreadId: null,
    inReplyToMessageId: null,
    attachments: [],
  });
  return {
    client,
    accountId: (account as NonNullable<typeof account>).id,
    otherId: (other as NonNullable<typeof other>).id,
    draft,
  };
};

describe('demo Sent lookup', () => {
  it('finds a sent mail by its account and Message-ID', async () => {
    const { client, accountId, draft } = await setup();
    await client.send({ source: 'inline', draft: draft(accountId), messageIdHeader: CHOSEN });

    expect(await client.lookupSentMail({ accountId, messageIdHeader: CHOSEN })).toEqual({
      status: 'sent',
    });
  });

  it('reports not_found for another Message-ID or another account', async () => {
    const { client, accountId, otherId, draft } = await setup();
    await client.send({ source: 'inline', draft: draft(accountId), messageIdHeader: CHOSEN });

    expect(
      await client.lookupSentMail({ accountId, messageIdHeader: '<other@relay.test>' }),
    ).toEqual({ status: 'not_found' });
    expect(await client.lookupSentMail({ accountId: otherId, messageIdHeader: CHOSEN })).toEqual({
      status: 'not_found',
    });
  });

  it('does not take a received message for a sent one', async () => {
    const { client } = await setup();
    const [thread] = (await client.listThreads({ view: 'inbox' })).items;
    expect(thread).toBeDefined();
    const { messages } = await client.getThread((thread as NonNullable<typeof thread>).id);
    const [received] = messages;
    expect(received?.messageIdHeader).toEqual(expect.any(String));
    const { accountId, messageIdHeader } = received as NonNullable<typeof received>;

    expect(
      await client.lookupSentMail({ accountId, messageIdHeader: messageIdHeader ?? '' }),
    ).toEqual({ status: 'not_found' });
  });
});
