import { request } from 'node:http';
import net from 'node:net';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { startE2eServers } from '../e2e-servers';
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
    const ports = { smtp: await freePort(), web: portOf(blocker) };

    await expect(startE2eServers(USER, ports)).rejects.toMatchObject({ code: 'EADDRINUSE' });

    expect(await isFree(ports.smtp)).toBe(true);
  });

  it('rotates the GreenMail password through the loopback route', async () => {
    const user = await createGreenMailMailbox();
    cleanups.push(() => user.remove());
    const servers = await startE2eServers(user, { smtp: await freePort(), web: await freePort() });
    cleanups.push(() => servers.close());

    const status = await postStatus(`${servers.webUrl}/__greenmail/rotate`);

    expect(status).toBe(204);
    await expect(appendToFolder(user, 'Sent', RAW)).rejects.toThrow(/IMAP refused: a1 NO/);
    await expect(
      appendToFolder({ ...user, password: servers.newPassword }, 'Sent', RAW),
    ).resolves.toBeUndefined();
  });
});
