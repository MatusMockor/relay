import { type Clock, EngineError } from '@relay/engine';
import {
  createLocalCore,
  type HistoryCadence,
  type LocalCore,
  type LocalCoreInput,
  type LocalStore,
  type LogLevel,
  StructuredLogger,
  systemClock,
  systemTimers,
  type Timers,
} from '@relay/local-runtime';
import type { SocketLink } from '@relay/react-native-node/sockets';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import {
  bundledMigrations,
  createSqliteLocalStore,
  migrateBundled,
  type QueueStall,
  type SnippetBuilder,
  type SqliteDatabase,
} from '@relay/store-sqlite/expo';
import type { Channel } from '../channel/channel';
import type { AttachmentFiles } from '../files/attachment-files';
import { safePost } from '../channel/safe-post';
import type { FromCore } from '../protocol/from-core';
import type { CorePowerEvent } from '../protocol/to-core';
import { bootFailed } from './boot-error';
import { HostLogSink, queueStallLogger, RemotePowerEvents } from './core-ports';
import { createCoreReceiver } from './core-receiver';
import { CoreRequests } from './core-requests';
import { mobileCoreInput } from './mobile-core-input';
import { PlatformCalls } from './platform-calls';
import { type ServedCore, serveCore } from './serve-core';
import { startBackgroundWhenActive, type StopWaitingForResume } from './start-background';

export interface CoreHostInput {
  readonly channel: Channel<FromCore>;
  readonly openDatabase: (onQueueStall: (stall: QueueStall) => void) => SqliteDatabase;
  readonly snippetBuilder: SnippetBuilder;
  readonly sockets: SocketLink;
  readonly logLevel?: LogLevel;
  readonly clock?: Clock;
  readonly timers?: Timers;
  readonly platformCallTimeoutMs?: number;
  readonly createCore?: (input: LocalCoreInput) => LocalCore;
  readonly files?: AttachmentFiles;
  readonly historyCadence?: Partial<HistoryCadence>;
  readonly google?: MobileGoogleConfig;
  readonly initialPower?: CorePowerEvent;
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
  stopWaitingForResume?: StopWaitingForResume;
}

export const startCoreHost = (input: CoreHostInput): CoreHost => {
  const post = (message: FromCore): boolean =>
    safePost((outgoing: FromCore) => input.channel.post(outgoing), message);
  const clock = input.clock ?? systemClock;
  const timers = input.timers ?? systemTimers;
  const logger = new StructuredLogger([new HostLogSink(post)], clock, input.logLevel);
  const calls = new PlatformCalls(post, {
    timers,
    logger,
    ...(input.platformCallTimeoutMs === undefined
      ? {}
      : { timeoutMs: input.platformCallTimeoutMs }),
  });
  const power = new RemotePowerEvents(input.initialPower);
  const resources: CoreResources = {};

  const logSafely = (message: string, error: unknown): void => {
    try {
      logger.error(message, { error });
    } catch {
      return;
    }
  };

  const boot = async (): Promise<ServedCore> => {
    const database = input.openDatabase(queueStallLogger(logger));
    resources.database = database;
    migrateBundled(database, {
      migrations: bundledMigrations,
      snippetBuilder: input.snippetBuilder,
    });
    const store = createSqliteLocalStore(database);
    resources.store = store;
    const createCore = input.createCore ?? createLocalCore;
    const core = createCore(mobileCoreInput({ store, calls, power, logger, clock, timers }, input));
    resources.core = core;
    await core.start();
    resources.stopWaitingForResume = await startBackgroundWhenActive(core, power, logger);
    return serveCore(core, { logger, clock, files: input.files });
  };

  const booting = Promise.resolve()
    .then(boot)
    .then(
      (served) => {
        post({ type: 'ready' });
        return served;
      },
      (error: unknown) => {
        post(bootFailed(error));
        logSafely('The core failed to boot', error);
        return null;
      },
    );
  const requests = new CoreRequests(booting, { post, logger, timers });

  const attempt = async (step: string, work: () => Promise<void> | void): Promise<void> => {
    try {
      await work();
    } catch (error) {
      logSafely(`Failed to close the ${step}`, error);
    }
  };

  const shutdown = async (): Promise<void> => {
    resources.stopWaitingForResume?.();
    await attempt('requests', () => requests.stop());
    await attempt('core', () => resources.core?.close());
    await attempt('store', () => {
      (resources.store ?? resources.database)?.close();
    });
    calls.stop(new EngineError('internal', 'The core is closed'));
    await attempt('sockets', () => {
      input.sockets.closeAll();
    });
    stopListening();
    post({ type: 'closed' });
  };
  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    closing ??= shutdown().catch(() => undefined);
    return closing;
  };

  const { sockets } = input;
  const receive = createCoreReceiver({ post, logger, requests, calls, power, sockets, close });
  const stopListening = input.channel.onMessage(receive);

  return { ready: requests.booted, receive, close };
};
