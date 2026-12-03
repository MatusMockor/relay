import { type Clock, EngineError, ValidationError } from '@relay/engine';
import {
  type LocalCore,
  type LocalStore,
  type LogLevel,
  StructuredLogger,
  systemClock,
  systemTimers,
  type Timers,
  createLocalCore,
} from '@relay/local-runtime';
import type { SocketLink } from '@relay/react-native-node/sockets';
import {
  bundledMigrations,
  createSqliteLocalStore,
  migrateBundled,
  type QueueStall,
  type SnippetBuilder,
  type SqliteDatabase,
} from '@relay/store-sqlite/expo';
import type { Channel } from '../channel/channel';
import { safePost } from '../channel/safe-post';
import type { FromCore } from '../protocol/from-core';
import { readToCore } from '../protocol/read-to-core';
import type { ToCore } from '../protocol/to-core';
import { bootFailed } from './boot-error';
import { HostLogSink, queueStallLogger, RemotePowerEvents } from './core-ports';
import { CoreRequests } from './core-requests';
import { mobileCoreInput } from './mobile-core-input';
import { PlatformCalls } from './platform-calls';

export interface CoreHostInput {
  readonly channel: Channel<FromCore>;
  readonly openDatabase: (onQueueStall: (stall: QueueStall) => void) => SqliteDatabase;
  readonly snippetBuilder: SnippetBuilder;
  readonly sockets: SocketLink;
  readonly logLevel?: LogLevel;
  readonly clock?: Clock;
  readonly timers?: Timers;
}

export interface CoreHost {
  readonly ready: Promise<void>;
  receive(message: unknown): void;
  close(): Promise<void>;
}

interface CoreResources {
  database?: SqliteDatabase;
  store?: LocalStore;
  core?: LocalCore;
}

const MALFORMED_PLATFORM_RESULT = 'Malformed platform result';
const CORE_CLOSED = 'The core is closed';

export const startCoreHost = (input: CoreHostInput): CoreHost => {
  const { channel } = input;
  const post = (message: FromCore): void => {
    safePost((outgoing: FromCore) => {
      channel.post(outgoing);
    }, message);
  };
  const clock = input.clock ?? systemClock;
  const logger = new StructuredLogger([new HostLogSink(post)], clock, input.logLevel);
  const calls = new PlatformCalls(post);
  const power = new RemotePowerEvents();
  const resources: CoreResources = {};

  const boot = async (): Promise<LocalCore> => {
    resources.database = input.openDatabase(queueStallLogger(logger));
    migrateBundled(resources.database, {
      migrations: bundledMigrations,
      snippetBuilder: input.snippetBuilder,
    });
    const store = createSqliteLocalStore(resources.database);
    resources.store = store;
    const timers = input.timers ?? systemTimers;
    const core = createLocalCore(mobileCoreInput({ store, calls, power, logger, clock, timers }));
    resources.core = core;
    await core.start();
    await core.background.start();
    return core;
  };

  const requests = new CoreRequests(
    Promise.resolve()
      .then(boot)
      .then(
        (core) => {
          post({ type: 'ready' });
          return core;
        },
        (error: unknown) => {
          logger.error('The core failed to boot', { error });
          post(bootFailed(error));
          return null;
        },
      ),
    { post, logger },
  );

  const attempt = async (step: string, work: () => Promise<void> | void): Promise<void> => {
    try {
      await work();
    } catch (error) {
      logger.error(`Failed to close the ${step}`, { error });
    }
  };

  const shutdown = async (): Promise<void> => {
    await requests.stop();
    await attempt('core', () => resources.core?.close());
    await attempt('store', () => {
      (resources.store ?? resources.database)?.close();
    });
    calls.stop(new EngineError('internal', CORE_CLOSED));
    stopListening();
    post({ type: 'closed' });
  };
  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    closing ??= shutdown().catch(() => undefined);
    return closing;
  };

  const route = (message: ToCore): void => {
    switch (message.type) {
      case 'invoke':
        requests.invoke(message.id, message.envelope);
        return;
      case 'stream.start':
        requests.startStream(message.envelope);
        return;
      case 'stream.cancel':
        requests.cancelStream(message.envelope);
        return;
      case 'platform.result':
        calls.settle(message.id, message.result);
        return;
      case 'power':
        power.emit(message.event);
        return;
      case 'socket':
        input.sockets.receive(message.message);
        return;
      case 'shutdown':
        void close();
    }
  };

  const receive = (raw: unknown): void => {
    try {
      const reading = readToCore(raw);
      if (reading.kind === 'reply') {
        post(reading.reply);
        return;
      }
      if (reading.kind === 'malformed-platform-result') {
        calls.refuse(reading.id, new ValidationError(MALFORMED_PLATFORM_RESULT));
        return;
      }
      route(reading.message);
    } catch (error) {
      logger.error('Failed to handle a message to the core', { error });
    }
  };
  const stopListening = channel.onMessage(receive);

  return { ready: requests.booted, receive, close };
};
