import type { RawSocket, RawSocketFactory } from '@relay/react-native-node/sockets';
import { nodeRawSocketFactory } from '@relay/react-native-node/testing';

export interface DroppableSockets {
  readonly factory: RawSocketFactory;
  dropAll(): number;
}

export const droppableSockets = (
  inner: RawSocketFactory = nodeRawSocketFactory,
): DroppableSockets => {
  const open = new Set<RawSocket>();
  return {
    factory: {
      connect: (options, onConnect) => {
        const socket = inner.connect(options, onConnect);
        open.add(socket);
        socket.on('close', () => {
          open.delete(socket);
        });
        return socket;
      },
    },
    dropAll: () => {
      const dropped = [...open];
      open.clear();
      dropped.forEach((socket) => {
        socket.destroy();
      });
      return dropped.length;
    },
  };
};
