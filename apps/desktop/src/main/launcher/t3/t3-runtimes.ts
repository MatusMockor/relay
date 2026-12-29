import {
  type AgentDirectory,
  type AgentLauncher,
  CachedAgentDirectory,
  type Clock,
  ImageAttacher,
  type LaunchReconciler,
  type LaunchRecordRepository,
  LaunchService,
  type LaunchServiceOptions,
  type MachineReporter,
  type ProjectAccess,
  type ProjectLists,
  ProjectRegistrar,
  type ProjectRegistry,
  type SourceFileFetcher,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import { machineLabelOf } from './mcp-address';
import type { T3ConnectionStore } from './t3-connection-store';

const ANSWER_WITHIN_MS = 12_000;

export const T3_CLIENT_NAME = 'relay-desktop';

export interface T3Runtime {
  readonly mcpUrl: string;
  readonly directory: AgentDirectory & MachineReporter & ProjectLists & ProjectAccess;
  readonly projects: ProjectRegistry;
  readonly launcher: AgentLauncher & LaunchReconciler;
}

export interface T3RuntimeSource {
  current(): Promise<T3Runtime | null>;
}

export interface T3RuntimesOptions {
  readonly connections: T3ConnectionStore;
  readonly records: LaunchRecordRepository;
  readonly files: SourceFileFetcher;
  readonly clock: Clock;
  readonly launch?: Pick<LaunchServiceOptions, 'delay' | 'lookupWaitsMs'>;
}

export class T3Runtimes implements T3RuntimeSource {
  private runtime: T3Runtime | null = null;

  constructor(private readonly options: T3RuntimesOptions) {}

  async current(): Promise<T3Runtime | null> {
    const connection = await this.options.connections.load();
    if (connection === null) {
      return null;
    }
    if (this.runtime?.mcpUrl !== connection.mcpUrl) {
      this.runtime = this.create(connection.mcpUrl);
    }
    return this.runtime;
  }

  private create(mcpUrl: string): T3Runtime {
    const { clock, connections, files, launch, records } = this.options;
    const sessions = new T3SessionService({
      mcpUrl,
      store: connections.sessionsOf(mcpUrl),
      clock,
    });
    const client = new T3McpClient({ mcpUrl, tokens: sessions, clientName: T3_CLIENT_NAME });
    const directory = new CachedAgentDirectory({
      client,
      sessions,
      clock,
      localLabel: machineLabelOf(mcpUrl),
      answerWithinMs: ANSWER_WITHIN_MS,
    });
    return {
      mcpUrl,
      directory,
      projects: new ProjectRegistrar({ client, sessions, lists: directory }),
      launcher: new LaunchService({
        client,
        sessions,
        records,
        clock,
        images: new ImageAttacher(client, files),
        ...launch,
      }),
    };
  }
}
