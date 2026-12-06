import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';
import { ImapFlow } from 'imapflow';
import { createTransport } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { afterEach, describe, expect, it } from 'vitest';
import { createDevTrust, type DevTrust, NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import * as tlsShim from '../../src/sockets/tls-shim';
import { RELAY_WRITE_WINDOW_BYTES } from '../../src/sockets/write-window';
import {
  Conversation,
  createMailAccount,
  deliverPlainMail,
  type MailAccount,
  type Relay,
  routeNodeTlsToShim,
  startRelay,
} from '../support/relay-harness';
import { startStartTlsServer, type StartTlsServer } from '../support/starttls-server';
import { STARTTLS_CERT_PEM, TEST_TRUST_PINS } from '../support/test-certificates';

const { greenmail } = testInfra;

const relayedSocket =
  (port: number, host: string): SMTPTransport.Options['getSocket'] =>
  (_options, callback) => {
    callback(null, { connection: netShim.connect(port, host) });
  };

const attachmentOfLatestMail = async (account: MailAccount): Promise<Buffer> => {
  const client = new ImapFlow({
    host: greenmail.host,
    port: greenmail.imapPort,
    secure: false,
    auth: { user: account.email, pass: account.password },
    logger: false,
  });
  await client.connect();
  await client.mailboxOpen('INBOX');
  const { content } = await client.download('*', '2');
  const chunks: Buffer[] = [];
  for await (const chunk of content) {
    chunks.push(Buffer.from(chunk as Uint8Array));
  }
  await client.logout();
  return Buffer.concat(chunks);
};

const errorOf = async (socket: RelaySocket): Promise<{ code?: unknown }> =>
  new Promise((resolve) => {
    socket.once('error', resolve);
  });

const secureConnectOf = async (socket: RelaySocket): Promise<void> =>
  new Promise((resolve, reject) => {
    socket.once('secureConnect', resolve);
    socket.once('error', reject);
  });

describe('socket relay against real servers', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  const relay = (trust: DevTrust): Relay => {
    const started = startRelay(trust);
    cleanups.push(() => {
      started.close();
    });
    return started;
  };

  const account = async (): Promise<MailAccount> => {
    const created = await createMailAccount();
    cleanups.push(() => created.remove());
    return created;
  };

  const server = async (
    options: Parameters<typeof startStartTlsServer>[0],
  ): Promise<StartTlsServer> => {
    const started = await startStartTlsServer(options);
    cleanups.push(() => started.close());
    return started;
  };

  afterEach(async () => {
    const failures: unknown[] = [];
    for (const cleanup of cleanups.splice(0).reverse()) {
      await Promise.resolve()
        .then(cleanup)
        .catch((error: unknown) => {
          failures.push(error);
        });
    }
    expect(failures).toEqual([]);
  });

  it('talks IMAPS through the relay', async () => {
    const user = await account();
    await deliverPlainMail(user, 'first');
    await deliverPlainMail(user, 'second');
    relay(createDevTrust(TEST_TRUST_PINS));

    const socket = tlsShim.connect({ host: greenmail.host, port: greenmail.imapsPort });
    const conversation = new Conversation(socket);
    await secureConnectOf(socket);
    await conversation.waitFor(/^\* OK[^\r]*\r\n/m);
    const login = await conversation.command('A1', `LOGIN ${user.email} ${user.password}`);
    const select = await conversation.command('A2', 'SELECT INBOX');
    await conversation.command('A3', 'LOGOUT');

    expect(socket.encrypted).toBe(true);
    expect(socket.authorized).toBe(true);
    expect(login).toMatch(/^A1 OK/m);
    expect(select).toMatch(/^\* 2 EXISTS\r$/m);
    expect(socket.bytesReceived).toBeGreaterThan(0);
  });

  it('upgrades a STARTTLS connection through the host', async () => {
    const starttls = await server({ protocol: 'smtp', port: 3587 });
    const relayed = relay(createDevTrust(TEST_TRUST_PINS));
    cleanups.push(routeNodeTlsToShim());
    const transport = createTransport({
      host: '127.0.0.1',
      port: starttls.port,
      secure: false,
      requireTLS: true,
      auth: { user: 'relay@relay.test', pass: 'relay-secret' },
      getSocket: relayedSocket(starttls.port, '127.0.0.1'),
    });
    cleanups.push(() => {
      transport.close();
    });

    await expect(transport.verify()).resolves.toBe(true);

    expect(starttls.commands).toContainEqual({ line: 'STARTTLS', secure: false });
    expect(starttls.commands.filter((command) => /^EHLO /.test(command.line))).toEqual([
      expect.objectContaining({ secure: false }),
      expect.objectContaining({ secure: true }),
    ]);
    expect(starttls.commands.filter((command) => /^AUTH PLAIN/.test(command.line))).toEqual([
      expect.objectContaining({ secure: true }),
    ]);
    expect(relayed.factory.upgrades).toEqual([
      { servername: '127.0.0.1', pinnedCertificatePem: STARTTLS_CERT_PEM },
    ]);
  });

  it('upgrades IMAP STARTTLS through the host', async () => {
    const starttls = await server({ protocol: 'imap' });
    const relayed = relay(
      createDevTrust([{ port: starttls.port, certificatePem: STARTTLS_CERT_PEM }]),
    );

    const plain = netShim.connect(starttls.port, '127.0.0.1');
    const plainTalk = new Conversation(plain);
    await plainTalk.waitFor(/^\* OK[^\r]*\r\n/m);
    const reply = await plainTalk.command('A1', 'STARTTLS');
    const secure = tlsShim.connect({ socket: plain, host: '127.0.0.1' });
    const secureTalk = new Conversation(secure);
    await secureConnectOf(secure);
    const capability = await secureTalk.command('A2', 'CAPABILITY');

    expect(reply).toBe('A1 OK Begin TLS negotiation now\r\n');
    expect(secure.encrypted).toBe(true);
    expect(capability).toMatch(/^A2 OK/m);
    expect(capability).toMatch(/AUTH=PLAIN/);
    expect(starttls.commands).toContainEqual({ line: 'A2 CAPABILITY', secure: true });
    expect(relayed.factory.upgrades).toEqual([
      { servername: '127.0.0.1', pinnedCertificatePem: STARTTLS_CERT_PEM },
    ]);
  });

  it('reconnects directly with TLS when wrapping a fresh plain socket', async () => {
    const user = await account();
    const relayed = relay(createDevTrust(TEST_TRUST_PINS));
    cleanups.push(routeNodeTlsToShim());
    const transport = createTransport({
      host: greenmail.host,
      port: greenmail.smtpsPort,
      secure: true,
      auth: { user: user.email, pass: user.password },
      getSocket: relayedSocket(greenmail.smtpsPort, greenmail.host),
    });
    cleanups.push(() => {
      transport.close();
    });

    const sent = await transport.sendMail({
      from: user.email,
      to: user.email,
      subject: 'direct tls',
      text: 'Ahoj',
    });

    expect(sent.accepted).toEqual([user.email]);
    expect(relayed.factory.connects.filter((options) => options.tls !== undefined)).toHaveLength(1);
    expect(relayed.factory.upgrades).toEqual([]);
    const socket = tlsShim.connect({ host: greenmail.host, port: greenmail.imapsPort });
    const conversation = new Conversation(socket);
    await conversation.waitFor(/^\* OK[^\r]*\r\n/m);
    await conversation.command('A1', `LOGIN ${user.email} ${user.password}`);
    const select = await conversation.command('A2', 'SELECT INBOX');
    await conversation.command('A3', 'LOGOUT');
    expect(select).toMatch(/^\* 1 EXISTS\r$/m);
  });

  it('sends a 5 MB message through the relay with a bounded window', async () => {
    const user = await account();
    const relayed = relay(createDevTrust(TEST_TRUST_PINS));
    cleanups.push(routeNodeTlsToShim());
    const transport = createTransport({
      host: greenmail.host,
      port: greenmail.smtpsPort,
      secure: true,
      auth: { user: user.email, pass: user.password },
      getSocket: relayedSocket(greenmail.smtpsPort, greenmail.host),
    });
    cleanups.push(() => {
      transport.close();
    });
    const attachment = randomBytes(3_750_000).toString('base64');

    const sent = await transport.sendMail({
      from: user.email,
      to: user.email,
      subject: 'large through the relay',
      text: 'Príloha',
      attachments: [{ filename: 'large.txt', content: attachment, contentType: 'text/plain' }],
    });

    expect(sent.accepted).toEqual([user.email]);
    const delivered = await attachmentOfLatestMail(user);
    expect(attachment).toHaveLength(5_000_000);
    expect(delivered.toString('latin1')).toBe(attachment);
    expect(relayed.factory.acknowledgedBytes()).toBeGreaterThan(5_000_000);
    expect(relayed.factory.peakUnacknowledgedBytes()).toBeGreaterThan(0);
    expect(relayed.factory.peakUnacknowledgedBytes()).toBeLessThanOrEqual(RELAY_WRITE_WINDOW_BYTES);
  }, 60_000);

  it('refuses the GreenMail certificate without a pin', async () => {
    relay(NO_DEV_TRUST);

    const socket = tlsShim.connect({ host: greenmail.host, port: greenmail.imapsPort });

    await expect(errorOf(socket)).resolves.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  });

  it('refuses rejectUnauthorized false', async () => {
    relay(NO_DEV_TRUST);

    const socket = tlsShim.connect({
      host: greenmail.host,
      port: greenmail.imapsPort,
      rejectUnauthorized: false,
    });

    await expect(errorOf(socket)).resolves.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
    expect(socket.authorized).toBe(false);
  });
});
