import { type AddressInfo, createServer, Socket } from 'node:net';
import { listenOnLoopback } from './loopback-listen';

export interface FreezingProxy {
  readonly host: string;
  readonly port: number;
  readonly connections: () => number;
  freeze(): void;
  thaw(): void;
  close(): Promise<void>;
}

export const startFreezingProxy = async (host: string, port: number): Promise<FreezingProxy> => {
  const sockets = new Set<Socket>();
  const state = { frozen: false, connections: 0 };
  const track = (socket: Socket): Socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    return socket;
  };
  const forward = (from: Socket, to: Socket): void => {
    from.on('data', (chunk: Buffer) => {
      if (state.frozen) {
        return;
      }
      to.write(chunk);
    });
    from.on('close', () => to.destroy());
  };
  const server = createServer((client) => {
    state.connections += 1;
    track(client);
    const upstream = track(new Socket());
    forward(client, upstream);
    forward(upstream, client);
    upstream.connect(port, host);
  });
  await listenOnLoopback(server);
  const { port: proxyPort } = server.address() as AddressInfo;
  return {
    host: '127.0.0.1',
    port: proxyPort,
    connections: () => state.connections,
    freeze: () => {
      state.frozen = true;
    },
    thaw: () => {
      state.frozen = false;
    },
    close: () =>
      new Promise<void>((resolve) => {
        sockets.forEach((socket) => socket.destroy());
        server.close(() => {
          resolve();
        });
      }),
  };
};
