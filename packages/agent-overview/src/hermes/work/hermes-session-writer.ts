import type { HermesWorkRef } from '@relay/shared/domain';
import { attachForWrite, detachConversation } from './hermes-attachment';
import type { HermesConnector } from './hermes-connector';
import type { HermesSnapshot } from './hermes-work-schemas';
import type { HermesWorkSocket } from './hermes-work-socket';

export interface WriteSession {
  readonly socket: HermesWorkSocket;
  readonly snapshot: HermesSnapshot;
}

export class HermesSessionWriter {
  constructor(private readonly connector: HermesConnector) {}

  async connected<Value>(
    signal: AbortSignal,
    work: (socket: HermesWorkSocket) => Promise<Value>,
  ): Promise<Value> {
    const socket = await this.connector.open(signal);
    const close = () => {
      socket.close();
    };
    signal.addEventListener('abort', close, { once: true });
    try {
      return await work(socket);
    } finally {
      signal.removeEventListener('abort', close);
      socket.close();
    }
  }

  attached<Value>(
    ref: HermesWorkRef,
    signal: AbortSignal,
    work: (session: WriteSession) => Promise<Value>,
  ): Promise<Value> {
    return this.connected(signal, async (socket) => {
      const snapshot = await attachForWrite(socket, ref);
      const value = await work({ socket, snapshot });
      await detachConversation(socket, ref, snapshot).catch(() => undefined);
      return value;
    });
  }
}
