import type { ApiErrorBody } from '@relay/shared/api';
import type { RelayBridge } from '@relay/shared/ipc';
import type { Channel } from '../channel/channel';
import type { CoreLogLevel, FromCore } from '../protocol/from-core';
import { readFromCore } from '../protocol/read-from-core';
import type { CorePowerEvent, ToCore } from '../protocol/to-core';
import { CoreBootError } from './core-boot-error';
import { deferred } from './deferred';
import { PlatformHost, type PlatformServices } from './platform-host';
import { CORE_NOT_RUNNING, TransportRelayBridge } from './transport-relay-bridge';

export interface CoreSockets {
  receive(message: unknown): void;
  closeAll(): void;
}

export interface CoreConnectionInput {
  readonly channel: Channel<ToCore>;
  readonly platform: PlatformServices;
  readonly sockets: CoreSockets;
  readonly log: (level: CoreLogLevel, line: string) => void;
}

export interface CoreConnection {
  readonly bridge: RelayBridge;
  readonly ready: Promise<void>;
  postPower(event: CorePowerEvent): void;
  postSocket(message: unknown): void;
  shutdown(): Promise<void>;
}

const MALFORMED_CALL: ApiErrorBody = {
  code: 'validation_failed',
  message: 'Malformed platform call',
};
const MALFORMED_REPLY: ApiErrorBody = { code: 'internal', message: 'Malformed core reply' };

export const connectCore = (input: CoreConnectionInput): CoreConnection => {
  const { channel, platform, sockets } = input;
  const log = (level: CoreLogLevel, line: string) => {
    try {
      input.log(level, line);
    } catch {
      return;
    }
  };
  const post = (message: ToCore) => {
    channel.post(message);
  };
  const send = (message: ToCore): boolean => {
    try {
      post(message);
      return true;
    } catch {
      log('error', `Failed to post ${message.type} to the core`);
      return false;
    }
  };
  const bridge = new TransportRelayBridge(post);
  const host = new PlatformHost(platform, post);
  const boot = deferred<undefined>();
  const closed = deferred<undefined>();
  boot.promise.catch(() => undefined);

  const stop = (error: ApiErrorBody) => {
    bridge.halt();
    boot.reject(new CoreBootError(error));
  };

  const route = (message: FromCore) => {
    switch (message.type) {
      case 'ready':
        boot.resolve(undefined);
        return;
      case 'boot.failed':
        stop(message.error);
        return;
      case 'invoke.result':
        bridge.settle(message.id, message.result);
        return;
      case 'stream.message':
        bridge.deliver(message.message);
        return;
      case 'platform.call':
        host.answer(message.id, message.call);
        return;
      case 'log':
        log(message.level, message.line);
        return;
      case 'socket':
        sockets.receive(message.message);
        return;
      case 'closed':
        stop(CORE_NOT_RUNNING);
        closed.resolve(undefined);
    }
  };

  const receive = (raw: unknown) => {
    const reading = readFromCore(raw);
    switch (reading.kind) {
      case 'message':
        route(reading.message);
        return;
      case 'malformed-call':
        host.refuse(reading.id, MALFORMED_CALL);
        return;
      case 'malformed-result':
        bridge.settle(reading.id, { ok: false, error: MALFORMED_REPLY });
        return;
      case 'malformed':
        log('warn', reading.line);
    }
  };

  const stopListening = channel.onMessage((raw) => {
    try {
      receive(raw);
    } catch {
      log('error', 'Failed to handle a message from the core');
    }
  });

  const close = async () => {
    bridge.halt();
    if (send({ type: 'shutdown' })) {
      await closed.promise;
    }
    stopListening();
    try {
      sockets.closeAll();
    } catch {
      log('error', 'Failed to close the core sockets');
    }
  };
  let closing: Promise<void> | undefined;

  return {
    bridge,
    ready: boot.promise,
    postPower: (event) => {
      send({ type: 'power', event });
    },
    postSocket: (message) => {
      send({ type: 'socket', message });
    },
    shutdown: () => {
      closing ??= close();
      return closing;
    },
  };
};
