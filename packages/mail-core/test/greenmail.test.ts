import { testInfra } from '@relay/config/test-infra';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { randomUUID } from 'node:crypto';
import { createTransport } from 'nodemailer';
import { afterEach, describe, expect, it } from 'vitest';

const { greenmail } = testInfra;

const imapClient = (user = greenmail.user.login, pass = greenmail.user.password) =>
  new ImapFlow({
    host: greenmail.host,
    port: greenmail.imapPort,
    secure: false,
    auth: { user, pass },
    logger: false,
  });

const smtpsTransport = (user: string, pass: string) =>
  createTransport({
    host: greenmail.host,
    port: greenmail.smtpsPort,
    secure: true,
    tls: { rejectUnauthorized: false },
    auth: { user, pass },
  });

type SmtpsTransport = ReturnType<typeof smtpsTransport>;

const closeClient = async (client: ImapFlow): Promise<void> => {
  if (client.usable) {
    await client.logout();
    return;
  }
  client.close();
};

const failureOf = (attempt: Promise<unknown>): Promise<unknown> =>
  attempt.then(
    () => undefined,
    (error: unknown) => error,
  );

describe('GreenMail test infrastructure', () => {
  const clients: ImapFlow[] = [];
  const transports: SmtpsTransport[] = [];

  afterEach(async () => {
    transports.splice(0).forEach((transport) => {
      transport.close();
    });
    await Promise.all(clients.splice(0).map(closeClient));
  });

  const trackedImap = (user?: string, pass?: string): ImapFlow => {
    const client = imapClient(user, pass);
    clients.push(client);
    return client;
  };

  const trackedSmtps = (user: string, pass: string): SmtpsTransport => {
    const transport = smtpsTransport(user, pass);
    transports.push(transport);
    return transport;
  };

  it('delivers mail sent over SMTP to the IMAP inbox of the test user', async () => {
    const subject = `relay smoke ${String(Date.now())}`;
    const transport = createTransport({
      host: greenmail.host,
      port: greenmail.smtpPort,
      secure: false,
      auth: { user: greenmail.user.login, pass: greenmail.user.password },
    });
    await transport.sendMail({
      from: 'Jira <jira@relay.test>',
      to: greenmail.user.email,
      subject,
      text: 'Ahoj, toto je test.',
    });

    const client = imapClient();
    clients.push(client);
    await client.connect();
    const mailboxes = await client.list();
    expect(mailboxes.map((mailbox) => mailbox.path)).toContain('INBOX');

    const lock = await client.getMailboxLock('INBOX');
    const uids = await client.search({ subject }, { uid: true });
    expect(uids).not.toBe(false);
    const [uid] = uids === false ? [] : uids;
    expect(uid).toBeTypeOf('number');
    const message = await client.fetchOne(String(uid), { source: true }, { uid: true });
    lock.release();

    expect(message).not.toBe(false);
    const source = message === false ? undefined : message.source;
    expect(source).toBeInstanceOf(Buffer);
    const parsed = await simpleParser(source ?? Buffer.alloc(0));
    expect(parsed.subject).toBe(subject);
    expect(parsed.text?.trim()).toBe('Ahoj, toto je test.');
  });

  it('rejects a wrong password', async () => {
    const failure = await failureOf(trackedImap(greenmail.user.login, 'wrong-password').connect());

    expect(failure).toMatchObject({ authenticationFailed: true });
  });

  it('rejects a user that was never created', async () => {
    const login = `never-created-${randomUUID().slice(0, 12)}@relay.test`;

    const failure = await failureOf(trackedImap(login, 'any-password').connect());

    expect(failure).toMatchObject({ authenticationFailed: true });
  });

  it('sends over SMTPS with valid credentials', async () => {
    const transport = trackedSmtps(greenmail.user.login, greenmail.user.password);

    const sent = await transport.sendMail({
      from: greenmail.user.email,
      to: greenmail.user.email,
      subject: `relay smtps ${randomUUID()}`,
      text: 'Ahoj cez SMTPS.',
    });

    expect(sent.accepted).toEqual([greenmail.user.email]);
  });

  it('refuses SMTPS with invalid credentials', async () => {
    const transport = trackedSmtps(greenmail.user.login, 'wrong-password');

    const failure = await failureOf(transport.verify());

    expect(failure).toMatchObject({ code: 'EAUTH', responseCode: 535 });
  });
});
