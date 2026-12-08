import type { Clock } from '@relay/engine';
import type {
  HistoryCadence,
  LocalCore,
  LocalCoreInput,
  LogLevel,
  Timers,
} from '@relay/local-runtime';
import {
  createDevTrust,
  createSocketLink,
  type DevRoutes,
  type DevTrust,
  installSocketLink,
  NO_DEV_ROUTES,
  SocketHost,
} from '@relay/react-native-node/sockets';
import {
  nodeRawSocketFactory,
  type RecordingRawSocketFactory,
  recordingRawSocketFactory,
  TEST_TRUST_PINS,
} from '@relay/react-native-node/testing';
import type { RawSocketFactory } from '@relay/react-native-node/sockets';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { openDatabase, type QueueStall, type SnippetBuilder } from '@relay/store-sqlite';
import type { Channel } from '../../src/channel/channel';
import { createInProcessChannelPair } from '../../src/channel/in-process-channel';
import type { AttachmentFiles } from '../../src/files/attachment-files';
import { type CoreHost, type CoreHostInput, startCoreHost } from '../../src/core/start-core-host';
import type { FromCore } from '../../src/protocol/from-core';
import type { CorePowerEvent, ToCore } from '../../src/protocol/to-core';
import { connectCore, type CoreConnection } from '../../src/rn/connect-core';
import { createTestPlatform, type TestPlatform } from './platform-services';

export const plainSnippet: SnippetBuilder = (text, html) => text ?? html ?? '';

export const openMemoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

export interface CoreHostHarnessOptions {
  readonly openDatabase?: CoreHostInput['openDatabase'];
  readonly platform?: TestPlatform;
  readonly timers?: Timers;
  readonly logLevel?: LogLevel;
  readonly trust?: DevTrust;
  readonly createCore?: (input: LocalCoreInput) => LocalCore;
  readonly files?: AttachmentFiles;
  readonly socketFactory?: RawSocketFactory;
  readonly historyCadence?: Partial<HistoryCadence>;
  readonly routes?: DevRoutes;
  readonly clock?: Clock;
  readonly google?: MobileGoogleConfig;
  readonly initialPower?: CorePowerEvent;
}

export interface PostedResult {
  readonly type: 'invoke.result' | 'mobile.result';
  readonly bytes: number;
}

export interface CoreHostHarness {
  readonly connection: CoreConnection;
  readonly host: CoreHost;
  readonly platform: TestPlatform;
  readonly socketFactory: RecordingRawSocketFactory;
  readonly logs: string[];
  readonly stallReporters: ((stall: QueueStall) => void)[];
  readonly results: PostedResult[];
  close(): Promise<void>;
}

const recordingResults = (
  channel: Channel<FromCore>,
  results: PostedResult[],
): Channel<FromCore> => ({
  post: (message) => {
    if (message.type === 'invoke.result' || message.type === 'mobile.result') {
      results.push({ type: message.type, bytes: JSON.stringify(message).length });
    }
    return channel.post(message);
  },
  onMessage: (listener) => channel.onMessage(listener),
});

export const startCoreHostHarness = (options: CoreHostHarnessOptions = {}): CoreHostHarness => {
  const pair = createInProcessChannelPair<FromCore, ToCore>({ clone: structuredClone });
  const platform = options.platform ?? createTestPlatform();
  const logs: string[] = [];
  const stallReporters: ((stall: QueueStall) => void)[] = [];
  const toCore = { post: (_message: unknown): boolean => false };
  const results: PostedResult[] = [];
  const socketFactory = recordingRawSocketFactory(options.socketFactory ?? nodeRawSocketFactory);
  const sockets = new SocketHost(
    socketFactory,
    (message) => toCore.post(message),
    options.trust ?? createDevTrust(TEST_TRUST_PINS),
    () => undefined,
    options.routes ?? NO_DEV_ROUTES,
  );
  const connection = connectCore({
    channel: pair.app,
    platform,
    sockets,
    log: (level, line) => logs.push(`${level}: ${line}`),
  });
  toCore.post = (message) => connection.postSocket(message);
  const link = createSocketLink((message) => {
    pair.core.post({ type: 'socket', message });
    return true;
  });
  installSocketLink(link);
  const open = options.openDatabase ?? openMemoryDatabase;
  const host = startCoreHost({
    channel: recordingResults(pair.core, results),
    openDatabase: (onQueueStall) => {
      stallReporters.push(onQueueStall);
      return open(onQueueStall);
    },
    snippetBuilder: plainSnippet,
    sockets: link,
    ...(options.timers === undefined ? {} : { timers: options.timers }),
    ...(options.logLevel === undefined ? {} : { logLevel: options.logLevel }),
    ...(options.createCore === undefined ? {} : { createCore: options.createCore }),
    ...(options.files === undefined ? {} : { files: options.files }),
    ...(options.historyCadence === undefined ? {} : { historyCadence: options.historyCadence }),
    ...(options.clock === undefined ? {} : { clock: options.clock }),
    ...(options.google === undefined ? {} : { google: options.google }),
    ...(options.initialPower === undefined ? {} : { initialPower: options.initialPower }),
  });
  return {
    connection,
    host,
    platform,
    socketFactory,
    logs,
    stallReporters,
    results,
    close: async () => {
      await connection.shutdown();
      await host.close();
    },
  };
};
