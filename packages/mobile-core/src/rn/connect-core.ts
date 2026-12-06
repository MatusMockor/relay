import type { ApiErrorBody } from '@relay/shared/api';
import type { IpcResult, RelayBridge } from '@relay/shared/ipc';
import type { Channel } from '../channel/channel';
import { safePost } from '../channel/safe-post';
import type { CoreLogLevel, FromCore } from '../protocol/from-core';
import type {
  MobileRequestKind,
  MobileRequestOf,
  MobileResultOf,
} from '../protocol/mobile-request';
import { readFromCore } from '../protocol/read-from-core';
import type { CorePowerEvent, ToCore } from '../protocol/to-core';
import { answerMalformed } from './answer-malformed';
import { CoreBootError } from './core-boot-error';
import { deferred } from './deferred';
import { PlatformHost, type PlatformServices } from './platform-host';
import { CORE_NOT_RUNNING, TransportRelayBridge } from './transport-relay-bridge';

export const CORE_SHUTDOWN_TIMEOUT_MS = 3_000;

export interface CoreSockets {
  receive(message: unknown): void;
  closeAll(): void;
}

export interface CoreConnectionInput {
  readonly channel: Channel<ToCore>;
  readonly platform: PlatformServices;
  readonly sockets: CoreSockets;
  readonly log: (level: CoreLogLevel, line: string) => void;
  readonly shutdownTimeoutMs?: number;
}

export interface CoreConnection {
  readonly bridge: RelayBridge;
  readonly ready: Promise<void>;
  readonly request: <Kind extends MobileRequestKind>(
    request: MobileRequestOf<Kind>,
  ) => Promise<IpcResult<MobileResultOf<Kind>>>;
  postPower(event: CorePowerEvent): void;
  postSocket(message: unknown): void;
  shutdown(): Promise<void>;
}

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
  const bridge = new TransportRelayBridge(post, log);
  const send = (message: ToCore): boolean => {
    if (safePost(post, message)) {
      return true;
    }
    log('error', `Failed to post ${message.type} to the core`);
    bridge.transportLost();
    return false;
  };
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
        bridge.settle(message.id, 'invoke', message.result);
        return;
      case 'mobile.result':
        bridge.settle(message.id, 'mobile', message.result);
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

  const stopListening = channel.onMessage((raw) => {
    try {
      const reading = readFromCore(raw);
      if (reading.kind === 'message') {
        route(reading.message);
        return;
      }
      answerMalformed(reading, { bridge, host, log });
    } catch {
      log('error', 'Failed to handle a message from the core');
    }
  });

  const waitForClosed = () =>
    new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        log('warn', 'The core did not confirm the shutdown in time');
        resolve();
      }, input.shutdownTimeoutMs ?? CORE_SHUTDOWN_TIMEOUT_MS);
      void closed.promise.then(() => {
        clearTimeout(timeout);
        resolve();
      });
    });

  const close = async () => {
    stop(CORE_NOT_RUNNING);
    if (send({ type: 'shutdown' })) {
      await waitForClosed();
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
    request: <Kind extends MobileRequestKind>(request: MobileRequestOf<Kind>) =>
      bridge.request(request) as Promise<IpcResult<MobileResultOf<Kind>>>,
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
