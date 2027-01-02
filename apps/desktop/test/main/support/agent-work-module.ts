import { HermesSession, NodeHttpTransport } from '@relay/agent-overview';
import { DeviceSettingsStore, NamespacedSecretStore } from '@relay/local-runtime';
import {
  type AgentOverview,
  type AgentWorkEvent,
  type AgentWorkRef,
  type AgentWorkSourceKind,
  DeviceSettingsSchema,
  type SourceKey,
} from '@relay/shared/domain';
import {
  AgentConfigStore,
  StoredAgentOverviewConfigSchema,
} from '../../../src/main/agent-overview/agent-config-store';
import { AgentOverviewGate } from '../../../src/main/agent-overview/agent-overview-gate';
import { createAgentCredentialStores } from '../../../src/main/agent-overview/secret-store-agent-credentials';
import {
  type AgentWorkModule,
  type AgentWorkTimeouts,
  createAgentWork,
} from '../../../src/main/composition/agent-work';
import { EncryptedFileSecretStore } from '../../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../../src/main/storage/json-file';
import { AesTestCipher } from './aes-test-cipher';
import { ManualTime } from './manual-time';
import { createTestLogger } from './memory-log-sink';
import { HERMES_REF, stubHermesWork, stubPaperclipWork } from './stub-agent-work';
import { createTempDir, type TempDir } from './temp-dir';

export const HERMES_SERVER = {
  baseUrl: 'https://hermes.example.test',
  signInProvider: 'sample',
};

export interface RunViewer {
  readonly events: AgentWorkEvent[];
  readonly ended: () => boolean;
  readonly leave: () => void;
}

export class AgentWorkModuleWorld {
  readonly time = new ManualTime();
  readonly hermes = stubHermesWork();
  readonly paperclip = stubPaperclipWork();
  readonly settings: DeviceSettingsStore;
  readonly config: AgentConfigStore;
  readonly work: AgentWorkModule;
  readonly logs: ReturnType<typeof createTestLogger>['sink'];
  overview: AgentOverview = [];
  readonly refreshed: AgentWorkSourceKind[] = [];
  onRefresh: () => void = () => undefined;
  created = 0;
  readonly gate: AgentOverviewGate;

  private constructor(
    readonly dir: TempDir,
    timeouts?: AgentWorkTimeouts,
  ) {
    const { logger, sink } = createTestLogger();
    const secrets = new EncryptedFileSecretStore(dir.file('secrets.json'), new AesTestCipher());
    const credentials = createAgentCredentialStores(
      new NamespacedSecretStore(secrets, 'agent-overview'),
    );
    this.logs = sink;
    this.settings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    this.config = new AgentConfigStore(
      new JsonFile(dir.file('agent-overview.json'), StoredAgentOverviewConfigSchema),
    );
    this.gate = new AgentOverviewGate(this.settings);
    this.work = createAgentWork({
      config: this.config,
      gate: this.gate,
      deviceSettings: this.settings,
      transport: new NodeHttpTransport(),
      hermesSession: new HermesSession(credentials.hermes),
      overview: {
        latest: () => this.overview,
        refreshSource: (source) => {
          this.refreshed.push(source);
          this.onRefresh();
          return Promise.resolve();
        },
      },
      signInRefused: () => undefined,
      timers: this.time,
      now: () => this.time.now(),
      logger,
      factories: {
        hermes: () => {
          this.created += 1;
          return this.hermes;
        },
        paperclip: () => this.paperclip,
      },
      ...(timeouts === undefined ? {} : { timeouts }),
    });
  }

  static async start(timeouts?: AgentWorkTimeouts): Promise<AgentWorkModuleWorld> {
    const world = new AgentWorkModuleWorld(await createTempDir(), timeouts);
    await world.config.apply({ source: 'hermes', config: HERMES_SERVER });
    await world.config.apply({
      source: 'paperclip',
      config: {
        connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
        webUrl: null,
      },
    });
    world.gate.start();
    world.work.start();
    return world;
  }

  async close(): Promise<void> {
    this.work.close();
    this.gate.stop();
    await this.dir.remove();
  }

  async hide(hiddenSources: SourceKey[]): Promise<void> {
    await this.settings.update({ hiddenSources });
  }

  view(ref: AgentWorkRef = HERMES_REF): RunViewer {
    const leaving = new AbortController();
    const events: AgentWorkEvent[] = [];
    let ended = false;
    const pump = async () => {
      for await (const event of this.work.handlers.runs.watch(ref, leaving.signal)) {
        events.push(event);
      }
      ended = true;
    };
    void pump();
    return {
      events,
      ended: () => ended,
      leave: () => {
        leaving.abort();
      },
    };
  }
}
