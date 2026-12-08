import { createServer, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';

export interface SilentMailServer {
  readonly port: number;
  close(): Promise<void>;
}

export const startSilentMailServer = async (): Promise<SilentMailServer> => {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    port,
    close: () =>
      new Promise<void>((resolve) => {
        sockets.forEach((socket) => {
          socket.destroy();
        });
        server.close(() => {
          resolve();
        });
      }),
  };
};
