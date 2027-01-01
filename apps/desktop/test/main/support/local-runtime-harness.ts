import { CliDetector, CliLocator, DefaultAiRunnerRegistry } from '@relay/ai';
import type {
  AiRunnerRegistry,
  ChatProviderRegistry,
  HistoryOptions,
  TaskSystemAdapterRegistry,
} from '@relay/engine';
import { type HistoryCadence, systemClock, systemTimers, type Timers } from '@relay/local-runtime';
import { SQLITE_MIGRATIONS_FOLDER } from '@relay/store-sqlite';
import type { RealtimeEvent } from '@relay/shared/realtime';
import type { RelayBridge } from '@relay/shared/ipc';
import { composeIpc } from '../../../src/main/composition/compose-ipc';
import type { AgentWorkFactories } from '../../../src/main/agent-work/agent-work-sources';
import type { AttachmentLauncher } from '../../../src/main/files/attachment-launcher';
import type { IpcRouters } from '../../../src/main/ipc/register-ipc';
import { resolveLocalPaths } from '../../../src/main/composition/local-paths';
import { createLocalRuntime, type LocalRuntime } from '../../../src/main/composition/local-runtime';
import type { MenuCommandRequests } from '../../../src/main/native/menu-command-requests';
import { createRelayBridge } from '../../../src/preload/create-bridge';
import { AesTestCipher } from './aes-test-cipher';
import { InMemoryIpc } from '../in-memory-ipc';
import { createTestLogger, type MemoryLogSink } from './memory-log-sink';
import { StubBrowser } from './stub-google';
import { TestPowerEvents } from './test-power-events';
import type { TempDir } from './temp-dir';

export interface LocalRuntimeHarness {
  readonly runtime: LocalRuntime;
  readonly bridge: RelayBridge;
  readonly routers: IpcRouters;
  readonly events: RealtimeEvent[];
  readonly logs: MemoryLogSink;
  close(): Promise<void>;
}

const NO_CLIS = new CliDetector({ locator: new CliLocator({ pathEnv: '', extraDirs: [] }) });

let streamSequence = 0;

export interface LocalRuntimeHarnessOptions {
  readonly withMailTools?: boolean;
  readonly aiRunners?: AiRunnerRegistry;
  readonly aiDetector?: CliDetector;
  readonly taskSystems?: TaskSystemAdapterRegistry;
  readonly chatProviders?: ChatProviderRegistry;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly timers?: Timers;
  readonly cipher?: AesTestCipher;
  readonly historyCadence?: Partial<HistoryCadence>;
  readonly historyOptions?: Partial<HistoryOptions>;
  readonly menuCommands?: MenuCommandRequests;
  readonly agentWork?: AgentWorkFactories;
  readonly attachmentLauncher?: AttachmentLauncher;
}

export const startLocalRuntime = (
  dir: TempDir,
  options: LocalRuntimeHarnessOptions = {},
): LocalRuntimeHarness => {
  const testLogger = createTestLogger();
  const runtime = createLocalRuntime({
    paths: resolveLocalPaths(dir.path, SQLITE_MIGRATIONS_FOLDER),
    cipher: options.cipher ?? new AesTestCipher(),
    power: new TestPowerEvents(),
    opener: new StubBrowser('approve'),
    timers: options.timers ?? systemTimers,
    clock: systemClock,
    logger: testLogger.logger,
    env: options.env ?? {},
    aiDetector: options.aiDetector ?? NO_CLIS,
    ...(options.aiDetector === undefined
      ? { aiRunners: options.aiRunners ?? new DefaultAiRunnerRegistry([]) }
      : {}),
    verifyGoogleAccounts: false,
    ...(options.taskSystems === undefined ? {} : { taskSystems: options.taskSystems }),
    ...(options.chatProviders === undefined ? {} : { chatProviders: options.chatProviders }),
    allowPlaintextMail: true,
    mcpEntry:
      options.withMailTools === true
        ? { command: process.execPath, args: ['relay-mail-mcp.js'], env: { RELAY_TEST: '1' } }
        : null,
    ...(options.agentWork === undefined ? {} : { agentWork: options.agentWork }),
    ...(options.historyCadence === undefined ? {} : { historyCadence: options.historyCadence }),
    ...(options.historyOptions === undefined ? {} : { historyOptions: options.historyOptions }),
  });
  const routers = composeIpc({
    app: {
      name: 'Relay',
      version: '0.1.0',
      isPackaged: false,
      platform: 'linux',
      electronVersion: '45.3.2',
    },
    ...runtime.ipc,
    ...(options.menuCommands === undefined ? {} : { menuCommands: options.menuCommands }),
    ...(options.attachmentLauncher === undefined
      ? {}
      : { attachmentLauncher: options.attachmentLauncher }),
  });
  const bridge = createRelayBridge(new InMemoryIpc(routers), () => {
    streamSequence += 1;
    return `stream-${String(streamSequence)}`;
  });
  const events: RealtimeEvent[] = [];
  const unsubscribe = bridge.subscribe('local.events', {
    onEvent: (event) => events.push(event),
  });
  return {
    runtime,
    bridge,
    routers,
    events,
    logs: testLogger.sink,
    close: async () => {
      unsubscribe();
      await runtime.close();
    },
  };
};
