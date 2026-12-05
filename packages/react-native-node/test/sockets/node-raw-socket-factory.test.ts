import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { nodeRawSocketFactory } from '../support/node-raw-socket-factory';

const servers: net.Server[] = [];

const listen = async (onSocket: (socket: net.Socket) => void): Promise<number> => {
  const server = net.createServer(onSocket);
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  expect(typeof address).toBe('object');
  return typeof address === 'object' && address !== null ? address.port : 0;
};

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => {
            resolve();
          });
        }),
    ),
  );
});

describe('nodeRawSocketFactory', () => {
  it('honours a readNext requested from inside a data listener', async () => {
    const port = await listen((socket) => {
      socket.write('first\r\n');
      setTimeout(() => socket.end('second\r\n'), 50);
    });
    const chunks: string[] = [];
    const done = new Promise<void>((resolve) => {
      const raw = nodeRawSocketFactory.connect({ host: '127.0.0.1', port }, () => undefined);
      raw.holdReads();
      raw.on('data', (value) => {
        chunks.push(
          typeof value === 'string' ? Buffer.from(value, 'base64').toString('latin1') : '',
        );
        raw.readNext();
      });
      raw.on('close', () => {
        resolve();
      });
    });

    await done;

    expect(chunks.join('')).toBe('first\r\nsecond\r\n');
  });

  it('never forwards plaintext injected after the TLS upgrade started', async () => {
    const port = await listen((socket) => {
      socket.write('220 ready\r\n');
      socket.once('data', () => {
        socket.end('250 injected\r\n');
      });
    });
    const chunks: string[] = [];
    const errors: unknown[] = [];
    let verified = false;
    await new Promise<void>((resolve) => {
      const raw = nodeRawSocketFactory.connect({ host: '127.0.0.1', port }, () => undefined);
      raw.on('data', (value) => {
        chunks.push(
          typeof value === 'string' ? Buffer.from(value, 'base64').toString('latin1') : '',
        );
        raw.startTls({ servername: '127.0.0.1' }, () => {
          verified = true;
        });
      });
      raw.on('error', (error) => errors.push(error));
      raw.on('close', () => {
        resolve();
      });
    });

    expect(chunks).toEqual(['220 ready\r\n']);
    expect(verified).toBe(false);
    expect(errors).toHaveLength(1);
  });
});
