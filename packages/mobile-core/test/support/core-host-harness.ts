import type { LocalCore, LocalCoreInput, LogLevel, Timers } from '@relay/local-runtime';
import {
  createDevTrust,
  createSocketLink,
  type DevTrust,
  installSocketLink,
  SocketHost,
} from '@relay/react-native-node/sockets';
import {
  nodeRawSocketFactory,
  type RecordingRawSocketFactory,
  recordingRawSocketFactory,
  TEST_TRUST_PINS,
} from '@relay/react-native-node/testing';
import { openDatabase, type QueueStall, type SnippetBuilder } from '@relay/store-sqlite';
import { createInProcessChannelPair } from '../../src/channel/in-process-channel';
import { type CoreHost, type CoreHostInput, startCoreHost } from '../../src/core/start-core-host';
import type { FromCore } from '../../src/protocol/from-core';
import type { ToCore } from '../../src/protocol/to-core';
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
}

export interface CoreHostHarness {
  readonly connection: CoreConnection;
  readonly host: CoreHost;
  readonly platform: TestPlatform;
  readonly socketFactory: RecordingRawSocketFactory;
  readonly logs: string[];
  readonly stallReporters: ((stall: QueueStall) => void)[];
  close(): Promise<void>;
}

export const startCoreHostHarness = (options: CoreHostHarnessOptions = {}): CoreHostHarness => {
  const pair = createInProcessChannelPair<FromCore, ToCore>({ clone: structuredClone });
  const platform = options.platform ?? createTestPlatform();
  const logs: string[] = [];
  const stallReporters: ((stall: QueueStall) => void)[] = [];
  const toCore = { post: (_message: unknown): void => undefined };
  const socketFactory = recordingRawSocketFactory(nodeRawSocketFactory);
  const sockets = new SocketHost(
    socketFactory,
    (message) => {
      toCore.post(message);
    },
    options.trust ?? createDevTrust(TEST_TRUST_PINS),
  );
  const connection = connectCore({
    channel: pair.app,
    platform,
    sockets,
    log: (level, line) => logs.push(`${level}: ${line}`),
  });
  toCore.post = (message) => {
    connection.postSocket(message);
  };
  const link = createSocketLink((message) => {
    pair.core.post({ type: 'socket', message });
  });
  installSocketLink(link);
  const open = options.openDatabase ?? openMemoryDatabase;
  const host = startCoreHost({
    channel: pair.core,
    openDatabase: (onQueueStall) => {
      stallReporters.push(onQueueStall);
      return open(onQueueStall);
    },
    snippetBuilder: plainSnippet,
    sockets: link,
    ...(options.timers === undefined ? {} : { timers: options.timers }),
    ...(options.logLevel === undefined ? {} : { logLevel: options.logLevel }),
    ...(options.createCore === undefined ? {} : { createCore: options.createCore }),
  });
  return {
    connection,
    host,
    platform,
    socketFactory,
    logs,
    stallReporters,
    close: async () => {
      await connection.shutdown();
      await host.close();
    },
  };
};
