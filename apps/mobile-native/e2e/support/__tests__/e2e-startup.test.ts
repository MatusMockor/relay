import net from 'node:net';
import { startImapPasswordGate } from '../../../test/support/imap-password-gate';
import { startE2eServers } from '../e2e-servers';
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

const USER = { email: 'e2e@relay.test', password: 'heslo', remove: () => Promise.resolve() };

describe('e2e server startup', () => {
  const held: net.Server[] = [];

  afterEach(async () => {
    await Promise.all(held.splice(0).map(release));
  });

  it('rejects the password gate when its port is taken', async () => {
    const blocker = await occupy(0, '127.0.0.1');
    held.push(blocker);
    const port = portOf(blocker);

    await expect(startImapPasswordGate('heslo', port)).rejects.toMatchObject({
      code: 'EADDRINUSE',
    });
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
    const ports = { smtp: await freePort(), gate: await freePort(), web: portOf(blocker) };

    await expect(startE2eServers(USER, ports)).rejects.toMatchObject({ code: 'EADDRINUSE' });

    expect(await isFree(ports.smtp)).toBe(true);
    expect(await isFree(ports.gate)).toBe(true);
  });
});
