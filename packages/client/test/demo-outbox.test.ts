import { MailClientError } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { DraftContent, SendBody } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const CHOSEN = '<outbox-1@relay.test>';

const setup = async (outbox: (body: SendBody) => Promise<void>) => {
  const client = createDemoMailClient({ outbox });
  const [account] = await client.listAccounts();
  const draft: DraftContent = {
    accountId: (account as NonNullable<typeof account>).id,
    to: [{ name: null, email: 'jana@relay.test' }],
    cc: [],
    bcc: [],
    subject: 'Zápisnica',
    body: 'Posielam zápisnicu.',
    inReplyToThreadId: null,
    inReplyToMessageId: null,
    attachments: [],
  };
  const body: SendBody = { source: 'inline', draft, messageIdHeader: CHOSEN };
  const lookup = () =>
    client.lookupSentMail({ accountId: draft.accountId, messageIdHeader: CHOSEN });
  return { client, body, lookup };
};

describe('demo outbox', () => {
  it('hands every send to the outbox before storing it', async () => {
    const handed: SendBody[] = [];
    const { client, body, lookup } = await setup((sent) => {
      handed.push(sent);
      return Promise.resolve();
    });

    expect(await client.send(body)).toMatchObject({ status: 'sent', messageIdHeader: CHOSEN });
    expect(handed).toEqual([body]);
    expect(await lookup()).toEqual({ status: 'sent' });
  });

  it('stores nothing when the outbox refuses the send', async () => {
    const refusal = new MailClientError({ code: 'provider_error', message: 'Schránka je plná' });
    const { client, body, lookup } = await setup(() => Promise.reject(refusal));

    await expect(client.send(body)).rejects.toBe(refusal);
    expect(await lookup()).toEqual({ status: 'not_found' });
  });

  it('answers an outbox that fails before it returns a promise with a rejection', async () => {
    const { client, body, lookup } = await setup(() => {
      JSON.parse('nie je to JSON');
      return Promise.resolve();
    });

    const sending = client.send(body);

    await expect(sending).rejects.toBeInstanceOf(SyntaxError);
    expect(await lookup()).toEqual({ status: 'not_found' });
  });
});
