import { createServer, Socket } from 'node:net';
import type { AddressInfo } from 'node:net';

export interface SwitchableProxy {
  readonly port: number;
  drop(): void;
  pass(): void;
  close(): Promise<void>;
}

export const startSwitchableProxy = async (
  host: string,
  port: number,
): Promise<SwitchableProxy> => {
  const sockets = new Set<Socket>();
  const state = { passing: true };
  const track = (socket: Socket): Socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    return socket;
  };
  const server = createServer((client) => {
    track(client);
    if (!state.passing) {
      client.destroy();
      return;
    }
    const upstream = track(new Socket());
    upstream.on('close', () => client.destroy());
    client.on('close', () => upstream.destroy());
    upstream.connect(port, host, () => {
      client.pipe(upstream).pipe(client);
    });
  });
  const listening = await new Promise<boolean>((resolve) => {
    server.once('error', () => {
      resolve(false);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve(true);
    });
  });
  expect(listening).toBe(true);
  const { port: proxyPort } = server.address() as AddressInfo;
  const destroyAll = (): void => {
    sockets.forEach((socket) => {
      socket.destroy();
    });
  };
  return {
    port: proxyPort,
    drop: () => {
      state.passing = false;
      destroyAll();
    },
    pass: () => {
      state.passing = true;
    },
    close: () =>
      new Promise<void>((resolve) => {
        destroyAll();
        server.close(() => {
          resolve();
        });
      }),
  };
};
