import { ProviderError } from '@relay/engine';
import type { ServerEndpoint } from '@relay/shared/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmtpMailSender } from '../../src';
import { createSmtpTransport, type SmtpTimeouts } from '../../src/smtp/smtp-transport';
import { buildAccount, passwordCredentials } from '../support/accounts';
import { createTokenProvider } from '../support/provider-harness';
import { type SilentServer, startSilentServer } from '../support/silent-server';
import { hangLookup, stubLookup } from '../support/stub-lookup';

const user = { email: 'me@relay.test', login: 'me@relay.test', password: 'secret' };
const PATIENT: SmtpTimeouts = { connectionMs: 10_000, greetingMs: 10_000, socketMs: 10_000 };

const verify = (smtp: ServerEndpoint, timeouts: Partial<SmtpTimeouts> = {}): Promise<void> => {
  const account = buildAccount(user);
  return new SmtpMailSender({
    tokens: createTokenProvider(),
    timeouts: { ...PATIENT, ...timeouts },
    allowPlaintext: true,
  }).verify({ ...account, settings: { ...account.settings, smtp } }, passwordCredentials(user));
};

describe('SMTP connection', () => {
  let server: SilentServer | null = null;

  afterEach(async () => {
    await server?.close();
    server = null;
  });

  const start = async (onClient?: Parameters<typeof startSilentServer>[0]) => {
    server = await startSilentServer(onClient);
    return server;
  };

  const expectReleased = (running: SilentServer): Promise<void> =>
    vi.waitFor(() => {
      expect(running.accepted()).toBe(1);
      expect(running.openConnections()).toBe(0);
    });

  it('falls back to IPv4 when the first IPv6 address refuses the connection', async () => {
    const running = await start((client) => client.end('554 No service\r\n'));
    stubLookup([
      { address: '::1', family: 6 },
      { address: '127.0.0.1', family: 4 },
    ]);

    const failure = verify({ host: 'smtp.relay.test', port: running.port, secure: false });

    await expect(failure).rejects.toThrow(/554 No service/);
    await expectReleased(running);
  });

  it('names every address that refused the connection', async () => {
    stubLookup([
      { address: '::1', family: 6 },
      { address: '127.0.0.1', family: 4 },
    ]);

    const failure = verify({ host: 'smtp.relay.test', port: 1, secure: true });

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.toThrow(
      'SMTP verify failed: connect ECONNREFUSED ::1:1; connect ECONNREFUSED 127.0.0.1:1',
    );
  });

  it('reports a refused connection to an IP address', async () => {
    const failure = verify({ host: '127.0.0.1', port: 1, secure: true });

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.toThrow('connect ECONNREFUSED 127.0.0.1:1');
  });

  it('applies the connection timeout while the connection is being opened', async () => {
    const lookup = hangLookup();

    const failure = verify(
      { host: 'smtp.relay.test', port: 465, secure: true },
      { connectionMs: 100 },
    );

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.toThrow('SMTP verify failed: Connection timeout');
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('applies the connection timeout to a TLS handshake that never completes', async () => {
    const running = await start();

    const failure = verify(
      { host: '127.0.0.1', port: running.port, secure: true },
      { connectionMs: 100 },
    );

    await expect(failure).rejects.toThrow('Connection timeout');
    await expectReleased(running);
  });

  it('applies the greeting timeout', async () => {
    const running = await start();

    const failure = verify(
      { host: '127.0.0.1', port: running.port, secure: false },
      { greetingMs: 100 },
    );

    await expect(failure).rejects.toThrow('Greeting never received');
    await expectReleased(running);
  });

  it('applies the socket timeout when the server stops answering', async () => {
    const running = await start((client) => client.write('220 relay.test\r\n'));

    const failure = verify(
      { host: '127.0.0.1', port: running.port, secure: false },
      { socketMs: 100 },
    );

    await expect(failure).rejects.toThrow('Timeout');
    await expectReleased(running);
  });

  it.each([true, false])(
    'reports a connection reset right after it opened (secure: %s)',
    async (secure) => {
      const running = await start((client) => client.resetAndDestroy());

      const failure = verify({ host: '127.0.0.1', port: running.port, secure });

      await expect(failure).rejects.toBeInstanceOf(ProviderError);
      await expectReleased(running);
    },
  );
});

describe('closing the SMTP transport', () => {
  const openTransport = () =>
    createSmtpTransport({
      endpoint: { host: 'smtp.relay.test', port: 465, secure: true },
      auth: { kind: 'password', user: user.login, password: user.password },
      timeouts: PATIENT,
    });

  it('abandons a connection that is still being opened', async () => {
    const lookup = hangLookup();
    const transport = openTransport();

    const verified = transport.verify();
    expect(lookup).toHaveBeenCalledTimes(1);
    transport.close();

    await expect(verified).rejects.toThrow('SMTP transport is closed');
  });

  it('does not open a connection afterwards', async () => {
    const lookup = hangLookup();
    const transport = openTransport();

    transport.close();

    await expect(transport.verify()).rejects.toThrow('SMTP transport is closed');
    expect(lookup).not.toHaveBeenCalled();
  });
});
