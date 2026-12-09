import type {
  RawConnectOptions,
  RawSocket,
  RawSocketFactory,
} from '@relay/react-native-node/sockets';
import { nodeRawSocketFactory } from '@relay/react-native-node/testing';
import type { Cleanups } from './send-world';
import { startSilentMailServer } from './silent-mail-server';

export interface StallingSockets extends RawSocketFactory {
  stall(): Promise<void>;
}

export const stallingSockets = (cleanups: Cleanups): StallingSockets => {
  const state: { silentPort: number | null } = { silentPort: null };
  const open = new Set<RawSocket>();
  const targetOf = (options: RawConnectOptions): RawConnectOptions =>
    state.silentPort === null ? options : { ...options, host: '127.0.0.1', port: state.silentPort };
  return {
    connect: (options, onConnect) => {
      const socket = nodeRawSocketFactory.connect(targetOf(options), onConnect);
      open.add(socket);
      socket.on('close', () => open.delete(socket));
      return socket;
    },
    stall: async () => {
      const silent = await startSilentMailServer();
      cleanups.push(() => silent.close());
      state.silentPort = silent.port;
      open.forEach((socket) => {
        socket.destroy();
      });
    },
  };
};
