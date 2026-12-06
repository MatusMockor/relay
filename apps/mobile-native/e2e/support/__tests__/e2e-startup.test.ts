import { get, request } from 'node:http';
import net from 'node:net';
import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import { z } from 'zod';
import { callGreenMail } from '../../../test/support/greenmail-api';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { startE2eServers } from '../e2e-servers';
import { AFTER_ROTATION_SUBJECT } from '../fix-password-mails';
import { appendToFolder } from '../imap-append';
import { startLoopbackWeb } from '../loopback-web';

const occupy = (port: number, host: string): Promise<net.Server> =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(port, host, () => {
      resolve(server);
    });
  });

const release = (server: net.Server): Promise<void> =>
  new Promise((resolve) => {
    server.close(() => {
      resolve();
    });
  });

const isFree = async (port: number, host = '127.0.0.1'): Promise<boolean> => {
  const server = await occupy(port, host).catch(() => null);
  if (server === null) {
    return false;
  }
  await release(server);
  return true;
};

const portOf = (server: net.Server): number => {
  const address = server.address();
  return typeof address === 'object' && address !== null ? address.port : 0;
};

const freePort = async (): Promise<number> => {
  const server = await occupy(0, '127.0.0.1');
  const port = portOf(server);
  await release(server);
  return port;
};

const postStatus = (url: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const call = request(url, { method: 'POST', agent: false }, (response) => {
      response.resume();
      response.on('end', () => {
        resolve(response.statusCode ?? 0);
      });
    });
    call.on('error', reject);
    call.end();
  });

const InboxSchema = z.array(z.object({ subject: z.string() }));
const ReceivedSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), count: z.number(), lastSubject: z.string().nullable() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);

const getJson = (url: string): Promise<{ status: number; body: unknown }> =>
  new Promise((resolve, reject) => {
    const call = get(url, { agent: false }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          body: JSON.parse(Buffer.concat(chunks).toString()),
        });
      });
    });
    call.on('error', reject);
  });

const deliver = async (to: string, subject: string): Promise<void> => {
  const transport = createTransport({
    host: testInfra.greenmail.host,
    port: testInfra.greenmail.smtpPort,
    secure: false,
  });
  await transport.sendMail({ from: 'a@relay.test', to, subject, text: 'Telo' });
  transport.close();
};

const freePorts = async () => ({
  smtp: await freePort(),
  imap: await freePort(),
  web: await freePort(),
});

const inboxSubjects = async (email: string): Promise<string[]> => {
  const reply = await callGreenMail(
    'GET',
    `/api/user/${encodeURIComponent(email)}/messages/INBOX/`,
  );
  expect(reply.status).toBe(200);
  const messages = InboxSchema.parse(JSON.parse(reply.body));
  return messages.map((message) => message.subject);
};

const USER = { email: 'e2e@relay.test', password: 'heslo', remove: () => Promise.resolve() };
const RAW = 'From: a@relay.test\r\nTo: b@relay.test\r\nSubject: Test\r\n\r\nTelo';

describe('e2e server startup', () => {
  const held: net.Server[] = [];
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    await Promise.all(held.splice(0).map(release));
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('releases the loopback host already listening when another host cannot bind', async () => {
    const blocker = await occupy(0, '::1');
    held.push(blocker);
    const port = portOf(blocker);

    await expect(startLoopbackWeb({}, port)).rejects.toMatchObject({ code: 'EADDRINUSE' });

    expect(await isFree(port)).toBe(true);
  });

  it('closes every server it started when a later one cannot bind', async () => {
    const blocker = await occupy(0, '127.0.0.1');
    held.push(blocker);
    const ports = { smtp: await freePort(), imap: await freePort(), web: portOf(blocker) };

    await expect(
      startE2eServers({ fixPassword: USER, recipient: USER }, ports),
    ).rejects.toMatchObject({ code: 'EADDRINUSE' });

    expect(await isFree(ports.smtp)).toBe(true);
    expect(await isFree(ports.imap)).toBe(true);
  });

  it('rotates the password of the fix-password user and delivers a mail after it', async () => {
    const user = await createGreenMailMailbox();
    cleanups.push(() => user.remove());
    const servers = await startE2eServers(
      { fixPassword: user, recipient: USER },
      await freePorts(),
    );
    cleanups.push(() => servers.close());

    const status = await postStatus(`${servers.webUrl}/__greenmail/rotate`);

    expect(status).toBe(204);
    await expect(appendToFolder(user, 'Sent', RAW)).rejects.toThrow(/IMAP refused: a1 NO/);
    await expect(
      appendToFolder({ ...user, password: servers.newPassword }, 'Sent', RAW),
    ).resolves.toBeUndefined();
    expect(await inboxSubjects(user.email)).toEqual([AFTER_ROTATION_SUBJECT]);
  });

  it('answers the received count and the last subject of the recipient', async () => {
    const recipient = await createGreenMailMailbox();
    cleanups.push(() => recipient.remove());
    const servers = await startE2eServers({ fixPassword: USER, recipient }, await freePorts());
    cleanups.push(() => servers.close());
    const url = `${servers.webUrl}/__greenmail/received`;

    const empty = await getJson(url);
    await deliver(recipient.email, 'Prvý');
    await deliver(recipient.email, 'Druhý');
    const filled = await getJson(url);

    expect(empty.status).toBe(200);
    expect(ReceivedSchema.parse(empty.body)).toEqual({ ok: true, count: 0, lastSubject: null });
    expect(ReceivedSchema.parse(filled.body)).toEqual({ ok: true, count: 2, lastSubject: 'Druhý' });
  });

  it('reports a failed receipt query instead of a count', async () => {
    const recipient = await createGreenMailMailbox();
    const servers = await startE2eServers({ fixPassword: USER, recipient }, await freePorts());
    cleanups.push(() => servers.close());
    await recipient.remove();

    const answer = await getJson(`${servers.webUrl}/__greenmail/received`);

    expect(answer.status).toBe(200);
    expect(ReceivedSchema.parse(answer.body)).toEqual({
      ok: false,
      error: `GreenMail did not list the inbox of ${recipient.email}: HTTP 400`,
    });
  });
});
