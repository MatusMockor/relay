import { type AddressInfo, createServer } from 'node:net';
import { listenOnLoopback } from './loopback-listen';

export interface ClosingTcpEndpoint {
  readonly port: number;
  close(): Promise<void>;
}

export const startClosingTcpEndpoint = async (): Promise<ClosingTcpEndpoint> => {
  const server = createServer((socket) => socket.destroy());
  await listenOnLoopback(server);
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise<void>((resolve) =>
        server.close(() => {
          resolve();
        }),
      ),
  };
};
