import net from 'node:net';
import { startImapPasswordGate } from '../../../test/support/imap-password-gate';
import { PASSWORD_GATE_PORT, startE2eServers } from '../e2e-servers';
import { LOOPBACK_WEB_PORT, startLoopbackWeb } from '../loopback-web';

const STARTTLS_SMTP_PORT = 3587;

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

const USER = { email: 'e2e@relay.test', password: 'heslo', remove: () => Promise.resolve() };

describe('e2e server startup', () => {
  const held: net.Server[] = [];

  afterEach(async () => {
    await Promise.all(held.splice(0).map(release));
  });

  it('rejects the password gate when its port is taken', async () => {
    const blocker = await occupy(0, '127.0.0.1');
    held.push(blocker);
    const address = blocker.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;

    await expect(startImapPasswordGate('heslo', port)).rejects.toMatchObject({
      code: 'EADDRINUSE',
    });
  });

  it('releases the loopback host already listening when another host cannot bind', async () => {
    held.push(await occupy(LOOPBACK_WEB_PORT, '::1'));

    await expect(startLoopbackWeb({})).rejects.toMatchObject({ code: 'EADDRINUSE' });

    expect(await isFree(LOOPBACK_WEB_PORT)).toBe(true);
  });

  it('closes every server it started when a later one cannot bind', async () => {
    held.push(await occupy(LOOPBACK_WEB_PORT, '127.0.0.1'));

    await expect(startE2eServers(USER)).rejects.toMatchObject({ code: 'EADDRINUSE' });

    expect(await isFree(STARTTLS_SMTP_PORT)).toBe(true);
    expect(await isFree(PASSWORD_GATE_PORT)).toBe(true);
  });
});
