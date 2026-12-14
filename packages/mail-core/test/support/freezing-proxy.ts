import { type AddressInfo, createServer, Socket } from 'node:net';
import { listenOnLoopback } from './loopback-listen';

export interface FreezingProxy {
  readonly host: string;
  readonly port: number;
  readonly connections: () => number;
  freeze(): void;
  freezeFrom(connection: number): void;
  thaw(): void;
  close(): Promise<void>;
}

export const startFreezingProxy = async (host: string, port: number): Promise<FreezingProxy> => {
  const sockets = new Set<Socket>();
  const state = { frozen: false, connections: 0, freezeFrom: Number.POSITIVE_INFINITY };
  const track = (socket: Socket): Socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => socket.destroy());
    return socket;
  };
  const forward = (from: Socket, to: Socket, connection: number): void => {
    from.on('data', (chunk: Buffer) => {
      if (state.frozen || connection >= state.freezeFrom) {
        return;
      }
      to.write(chunk);
    });
    from.on('close', () => to.destroy());
  };
  const server = createServer((client) => {
    state.connections += 1;
    const connection = state.connections;
    track(client);
    const upstream = track(new Socket());
    forward(client, upstream, connection);
    forward(upstream, client, connection);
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
    freezeFrom: (connection) => {
      state.freezeFrom = connection;
    },
    thaw: () => {
      state.frozen = false;
      state.freezeFrom = Number.POSITIVE_INFINITY;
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
