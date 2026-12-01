import { testInfra, type GreenMailUser } from '@relay/config/test-infra';
import { ProviderError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SmtpMailSender } from '../../src';
import { buildAccount, passwordCredentials } from '../support/accounts';
import { createGreenMailUser, deleteGreenMailUser } from '../support/greenmail';
import { buildOutgoing } from '../support/outgoing';
import { createTokenProvider } from '../support/provider-harness';
import {
  type SmtpCertificate,
  smtpCertificate,
  type SmtpTlsMode,
  type SmtpTlsServer,
  startSmtpTlsServer,
} from '../support/smtp-tls-server';

const user = { email: 'me@relay.test', login: 'me@relay.test', password: 'secret' };
const tokens = createTokenProvider();

describe.each<SmtpTlsMode>(['implicit', 'starttls'])('SMTP over %s TLS', (mode) => {
  let server: SmtpTlsServer | null = null;

  afterEach(async () => {
    await server?.close();
    server = null;
  });

  const start = async (certificate: SmtpCertificate): Promise<SmtpTlsServer> => {
    server = await startSmtpTlsServer(mode, certificate);
    return server;
  };

  const verify = (host: string, { port }: SmtpTlsServer, ca?: string): Promise<void> => {
    const account = buildAccount(user);
    const smtp = { host, port, secure: mode === 'implicit' };
    return new SmtpMailSender({ tokens, tls: ca === undefined ? undefined : { ca } }).verify(
      { ...account, settings: { ...account.settings, smtp } },
      passwordCredentials(user),
    );
  };

  const expectReleased = (running: SmtpTlsServer): Promise<void> =>
    vi.waitFor(() => {
      expect(running.openConnections()).toBe(0);
    });

  it('sends the hostname as SNI and accepts its certificate', async () => {
    const running = await start('hostname');

    await verify('localhost', running, smtpCertificate('hostname'));

    expect(running.servernames).toEqual(['localhost']);
    expect(running.securedCommands).toContainEqual(expect.stringMatching(/^EHLO /));
    await expectReleased(running);
  });

  it('sends no SNI for an IP address and still accepts its certificate', async () => {
    const running = await start('address');

    await verify('127.0.0.1', running, smtpCertificate('address'));

    expect(running.servernames).toEqual([false]);
    await expectReleased(running);
  });

  it.each<{ host: string; certificate: SmtpCertificate }>([
    { host: 'localhost', certificate: 'address' },
    { host: '127.0.0.1', certificate: 'hostname' },
  ])(
    'rejects a trusted certificate issued for another name than $host',
    async ({ host, certificate }) => {
      const running = await start(certificate);

      const failure = verify(host, running, smtpCertificate(certificate));

      await expect(failure).rejects.toBeInstanceOf(ProviderError);
      await expect(failure).rejects.toThrow(/does not match certificate's altnames/);
      expect(running.securedCommands).toEqual([]);
      await expectReleased(running);
    },
  );

  it('rejects a certificate that is not trusted', async () => {
    const running = await start('hostname');

    const failure = verify('localhost', running);

    await expect(failure).rejects.toBeInstanceOf(ProviderError);
    await expect(failure).rejects.toThrow(/self-signed certificate/);
    expect(running.securedCommands).toEqual([]);
    await expectReleased(running);
  });
});

describe('SMTP over implicit TLS against GreenMail', () => {
  let mailbox: GreenMailUser;

  beforeEach(async () => {
    mailbox = await createGreenMailUser();
  });

  afterEach(async () => {
    await deleteGreenMailUser(mailbox);
  });

  const account = () => {
    const base = buildAccount(mailbox);
    const smtp = { host: 'localhost', port: testInfra.greenmail.smtpsPort, secure: true };
    return { ...base, settings: { ...base.settings, smtp } };
  };

  it('logs in and sends over the upgraded connection', async () => {
    const sender = new SmtpMailSender({ tokens, tls: { rejectUnauthorized: false } });

    const sent = await sender.send(
      account(),
      passwordCredentials(mailbox),
      buildOutgoing(mailbox.email),
    );

    expect(sent.acceptedRecipients).toEqual([mailbox.email]);
  });

  it('refuses the self-signed certificate by default', async () => {
    const sender = new SmtpMailSender({ tokens });

    await expect(sender.verify(account(), passwordCredentials(mailbox))).rejects.toThrow(
      /certificate/,
    );
  });
});
