import { MailClientError } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import type { AccountId, RelayBridge, SendBody } from '@relay/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Channel } from '../src/channel/channel';
import { createInProcessChannelPair } from '../src/channel/in-process-channel';
import type { ToCore } from '../src/protocol/to-core';
import { connectCore } from '../src/rn/connect-core';
import { MALFORMED_REPLY } from '../src/rn/pending-calls';
import { TransportRelayBridge } from '../src/rn/transport-relay-bridge';
import { ManualCore } from './support/manual-core';
import { createTestPlatform } from './support/platform-services';
import { RecordingSockets } from './support/recording-sockets';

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

const quietLog = (): void => undefined;

const refusingInvokes = (channel: Channel<ToCore>): Channel<ToCore> => ({
  post: (message) => (message.type === 'invoke' ? false : channel.post(message)),
  onMessage: (listener) => channel.onMessage(listener),
});

const rejectionOf = (bridge: RelayBridge): Promise<unknown> =>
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
  }, quietLog);
  const sent = rejectionOf(bridge);
  const sendId = (): number => {
    const message = posted.find(({ type }) => type === 'invoke');
    expect(message).toBeDefined();
    return message?.type === 'invoke' ? message.id : -1;
  };
  return { bridge, sent, sendId };
};

const sendingCore = async () => {
  const pair = createInProcessChannelPair<unknown, unknown>({ clone: structuredClone });
  const core = new ManualCore(pair.core);
  const connection = connectCore({
    channel: pair.app,
    platform: createTestPlatform(),
    sockets: new RecordingSockets(),
    log: () => undefined,
  });
  connection.ready.catch(() => undefined);
  const sent = createLocalMailClient(connection.bridge)
    .send(BODY)
    .then(
      () => null,
      (error: unknown) => error,
    );
  await vi.waitFor(() => {
    expect(core.types()).toContain('invoke');
  });
  return { core, connection, sent };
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
    const bridge = new TransportRelayBridge(() => undefined, quietLog);
    bridge.halt();

    expect(await deliveryOf(rejectionOf(bridge))).toBe(null);
  });

  it('stays a definite rejection when the request cannot be posted', async () => {
    const pair = createInProcessChannelPair<unknown, ToCore>({ clone: structuredClone });
    const core = new ManualCore(pair.core);
    const connection = connectCore({
      channel: refusingInvokes(pair.app),
      platform: createTestPlatform(),
      sockets: new RecordingSockets(),
      log: () => undefined,
    });
    connection.ready.catch(() => undefined);

    expect(await deliveryOf(rejectionOf(connection.bridge))).toBe(null);
    expect(core.types()).not.toContain('invoke');
  });

  it('is uncertain when the app shuts the core down', async () => {
    const { connection, sent } = await sendingCore();

    await connection.shutdown();

    expect(await deliveryOf(sent)).toBe('uncertain');
  });

  it('is uncertain when the core reports it closed', async () => {
    const { core, sent } = await sendingCore();

    core.post({ type: 'closed' });

    expect(await deliveryOf(sent)).toBe('uncertain');
  });

  it('is uncertain when the core reports a failed boot', async () => {
    const { core, sent } = await sendingCore();

    core.post({ type: 'boot.failed', error: { code: 'internal', message: 'Migrácia zlyhala' } });

    expect(await deliveryOf(sent)).toBe('uncertain');
  });

  it('keeps stream errors definite when the transport is lost', () => {
    const bridge = new TransportRelayBridge(() => undefined, quietLog);
    const errors: unknown[] = [];
    bridge.subscribe('local.events', {
      onEvent: () => undefined,
      onError: (error) => errors.push(error),
    });

    bridge.transportLost();

    expect(errors).toEqual([
      { code: 'internal', message: 'Spojenie s jadrom aplikácie sa prerušilo.' },
    ]);
  });
});
