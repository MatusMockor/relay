import {
  createLocalMailHandlers,
  createLocalStreamHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
} from '@relay/local-runtime/ipc';
import { type LocalCoreHarness, startLocalCore } from '@relay/local-runtime/testing';
import type { IpcStreamMessage } from '@relay/shared/ipc';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import type { Channel } from '../../src/channel/channel';
import type { FromCore } from '../../src/protocol/from-core';
import { readToCore } from '../../src/protocol/read-to-core';
import type { ToCore } from '../../src/protocol/to-core';

export interface RouterCore {
  readonly harness: LocalCoreHarness;
  readonly received: ToCore[];
  close(): Promise<void>;
}

export const serveRouterCore = (channel: Channel<FromCore>): RouterCore => {
  const harness = startLocalCore();
  const { core } = harness;
  const deps = {
    userId: LOCAL_USER_ID,
    services: core.services,
    sync: core.sync,
    history: core.history,
    hub: core.hub,
  };
  const invokes = new IpcInvokeRouter(createLocalMailHandlers(deps));
  const streams = new IpcStreamRouter(createLocalStreamHandlers(core.hub));
  const received: ToCore[] = [];

  const handle = (message: ToCore) => {
    received.push(message);
    if (message.type === 'invoke') {
      void invokes.dispatch(message.envelope).then((result) => {
        channel.post({ type: 'invoke.result', id: message.id, result });
      });
      return;
    }
    if (message.type === 'stream.start') {
      const post = (streamMessage: IpcStreamMessage) => {
        channel.post({ type: 'stream.message', message: streamMessage });
      };
      const started = streams.start(message.envelope, post);
      if (started.ok) {
        return;
      }
      post({ streamId: message.envelope.streamId, kind: 'error', error: started.error });
      return;
    }
    if (message.type === 'stream.cancel') {
      streams.cancel(message.envelope);
    }
  };

  const stopListening = channel.onMessage((raw) => {
    const reading = readToCore(raw);
    if (reading.kind === 'reply') {
      channel.post(reading.reply);
      return;
    }
    if (reading.kind === 'malformed-platform-result') {
      return;
    }
    handle(reading.message);
  });

  return {
    harness,
    received,
    close: async () => {
      stopListening();
      streams.cancelAll();
      await harness.close();
    },
  };
};
