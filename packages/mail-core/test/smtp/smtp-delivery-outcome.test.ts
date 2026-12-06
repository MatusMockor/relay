import { DeliveryUncertainError, ProviderError } from '@relay/engine';
import type { ServerEndpoint } from '@relay/shared/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { SmtpMailSender } from '../../src';
import type { SmtpTimeouts } from '../../src/smtp/smtp-transport';
import { buildAccount, passwordCredentials } from '../support/accounts';
import {
  type LostReplySmtpOptions,
  type LostReplySmtpServer,
  startLostReplySmtpServer,
} from '../support/lost-reply-smtp-server';
import { buildOutgoing } from '../support/outgoing';
import { createTokenProvider } from '../support/provider-harness';

const user = { email: 'me@relay.test', login: 'me@relay.test', password: 'secret' };
const PATIENT: SmtpTimeouts = { connectionMs: 10_000, greetingMs: 10_000, socketMs: 10_000 };

const send = (smtp: ServerEndpoint, timeouts: Partial<SmtpTimeouts> = {}) => {
  const account = buildAccount(user);
  return new SmtpMailSender({
    tokens: createTokenProvider(),
    timeouts: { ...PATIENT, ...timeouts },
    allowPlaintext: true,
  }).send(
    { ...account, settings: { ...account.settings, smtp } },
    passwordCredentials(user),
    buildOutgoing(user.email, { messageIdHeader: '<lost@relay.test>' }),
  );
};

describe('SMTP delivery outcome', () => {
  let server: LostReplySmtpServer | null = null;

  afterEach(async () => {
    await server?.close();
    server = null;
  });

  const start = async (options: LostReplySmtpOptions = {}) => {
    server = await startLostReplySmtpServer(options);
    return { host: '127.0.0.1', port: server.port, secure: false };
  };

  it('reports an uncertain delivery when the final reply is lost', async () => {
    const endpoint = await start();

    const failure = send(endpoint);

    await expect(failure).rejects.toBeInstanceOf(DeliveryUncertainError);
    await expect(failure).rejects.toMatchObject({ code: 'provider_error', delivery: 'uncertain' });
    expect(server?.accepted()).toBe(1);
  });

  it('reports an uncertain delivery when the final reply times out', async () => {
    const endpoint = await start({ hold: true });

    const failure = send(endpoint, { socketMs: 200 });

    await expect(failure).rejects.toBeInstanceOf(DeliveryUncertainError);
    expect(server?.accepted()).toBe(1);
  });

  it('reports an uncertain delivery when the final reply is cut off', async () => {
    const endpoint = await start({ partialReply: '250 2.0.0 Ok: queued' });

    const failure = send(endpoint);

    await expect(failure).rejects.toBeInstanceOf(DeliveryUncertainError);
    expect(server?.accepted()).toBe(1);
  });

  it('reports a rejection when a cut-off reply is a 4xx', async () => {
    const endpoint = await start({ partialReply: '451 4.3.0 Try again later' });

    const failure = send(endpoint);

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.not.toBeInstanceOf(DeliveryUncertainError);
  });

  it('reports a rejection when the server answers 554 after the data', async () => {
    const endpoint = await start({ reject: 554 });

    const failure = send(endpoint);

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.not.toBeInstanceOf(DeliveryUncertainError);
    await expect(failure).rejects.toThrow(/554 Message rejected/);
    expect(server?.accepted()).toBe(1);
  });

  it('reports a rejection when the connection is refused', async () => {
    const failure = send({ host: '127.0.0.1', port: 1, secure: false });

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.not.toBeInstanceOf(DeliveryUncertainError);
  });

  it('reports a rejection when the connection closes before the data', async () => {
    const endpoint = await start({ closeAt: 'RCPT' });

    const failure = send(endpoint);

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.not.toBeInstanceOf(DeliveryUncertainError);
    expect(server?.accepted()).toBe(0);
  });
});
