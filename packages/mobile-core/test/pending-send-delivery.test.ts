import { MailClientError } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import type { AccountId, SendBody } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import type { ToCore } from '../src/protocol/to-core';
import { MALFORMED_REPLY } from '../src/rn/pending-calls';
import { TransportRelayBridge } from '../src/rn/transport-relay-bridge';

const BODY: SendBody = {
  source: 'inline',
  messageIdHeader: '<pending@relay.test>',
  draft: {
    accountId: 'account-1' as AccountId,
    to: [{ name: null, email: 'jana@relay.test' }],
    cc: [],
    bcc: [],
    subject: 'Zápisnica',
    body: 'Posielam zápisnicu.',
    inReplyToThreadId: null,
    inReplyToMessageId: null,
    attachments: [],
  },
};

const rejectionOf = (bridge: TransportRelayBridge): Promise<unknown> =>
  createLocalMailClient(bridge)
    .send(BODY)
    .then(
      () => null,
      (error: unknown) => error,
    );

const pendingSend = () => {
  const posted: ToCore[] = [];
  const bridge = new TransportRelayBridge((message) => {
    posted.push(message);
  });
  const sent = rejectionOf(bridge);
  const sendId = (): number => {
    const message = posted.find(({ type }) => type === 'invoke');
    expect(message).toBeDefined();
    return message?.type === 'invoke' ? message.id : -1;
  };
  return { bridge, sent, sendId };
};

const deliveryOf = async (sent: Promise<unknown>): Promise<string | null> => {
  const error = await sent;
  expect(error).toBeInstanceOf(MailClientError);
  return error instanceof MailClientError ? error.delivery : null;
};

describe('a send pending in the core', () => {
  it('is uncertain when the transport is lost', async () => {
    const { bridge, sent } = pendingSend();

    bridge.transportLost();

    expect(await deliveryOf(sent)).toBe('uncertain');
  });

  it('is uncertain when the reply is malformed', async () => {
    const { bridge, sent, sendId } = pendingSend();

    bridge.settle(sendId(), 'mobile', { ok: true, data: null });

    expect(await deliveryOf(sent)).toBe('uncertain');
  });

  it('is uncertain when the reply cannot be read', async () => {
    const { bridge, sent, sendId } = pendingSend();

    bridge.refuse(sendId(), MALFORMED_REPLY);

    expect(await deliveryOf(sent)).toBe('uncertain');
  });

  it('stays a definite rejection when the core is not running', async () => {
    const bridge = new TransportRelayBridge(() => undefined);
    bridge.halt();

    expect(await deliveryOf(rejectionOf(bridge))).toBe(null);
  });

  it('stays a definite rejection when the request cannot be posted', async () => {
    const bridge = new TransportRelayBridge(() => {
      JSON.parse('{');
    });

    expect(await deliveryOf(rejectionOf(bridge))).toBe(null);
  });
});
