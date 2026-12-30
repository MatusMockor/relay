import {
  CachedAgentDirectory,
  HttpsFileFetcher,
  ImageAttacher,
  LaunchService,
  ProjectRegistrar,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import {
  type FakeAccess,
  type FakeEnvironment,
  fakeProject,
  type FakeProject,
  fakeProvider,
  type FakeProvider,
  FakeT3Server,
  MemoryLaunchRecordRepository,
  MemoryT3SessionStore,
} from '@relay/agent-launch/testing';
import { onTestFinished } from 'vitest';
import type { DiscordBridgeOptions } from '../../../src/discord';
import { BridgeHarness } from './bridge-harness';
import { checkCommand, discordMessage } from './interactions';
import { LAPTOP, LOCAL } from './memory-agent-directory';
import type { ResponseView } from './response-view';

export const LAUNCH = 't3_thread_launch';
export const PROJECTS = 't3_project_list';

export const t3Project = (id: string, overrides: Partial<FakeProject> = {}): FakeProject =>
  fakeProject({
    id,
    title: `Projekt ${id}`,
    workspaceRoot: `/work/${id}`,
    repositoryIdentity: null,
    ...overrides,
  });

export const repository = (canonicalKey: string): Pick<FakeProject, 'repositoryIdentity'> => ({
  repositoryIdentity: { canonicalKey },
});

export const claude = (overrides: Partial<FakeProvider> = {}): FakeProvider =>
  fakeProvider({
    providerInstanceId: 'claude',
    driverKind: 'claudeAgent',
    displayName: 'Claude',
    models: [
      { id: 'opus', label: 'Opus' },
      { id: 'sonnet', label: 'Sonnet' },
    ],
    ...overrides,
  });

export const codex = (overrides: Partial<FakeProvider> = {}): FakeProvider =>
  fakeProvider({
    providerInstanceId: 'codex',
    driverKind: 'codex',
    displayName: 'Codex',
    models: [{ id: 'gpt', label: 'GPT' }],
    ...overrides,
  });

export interface LiveBenchOptions {
  access?: FakeAccess;
  bridge?: Partial<DiscordBridgeOptions>;
}

export class LiveBench {
  readonly harness = new BridgeHarness();
  readonly records = new MemoryLaunchRecordRepository();
  readonly mac: FakeEnvironment;
  private readonly store = new MemoryT3SessionStore();

  private constructor(readonly t3: FakeT3Server) {
    t3.state.local.providers = [claude(), codex()];
    t3.state.local.projects = [
      t3Project('alpha', { ...repository('repo/alpha'), updatedAt: '2026-12-01T00:00:00Z' }),
      t3Project('beta', { ...repository('repo/beta'), updatedAt: '2026-12-20T00:00:00Z' }),
    ];
    this.mac = t3.linkMachine({
      environmentId: LAPTOP,
      label: 'Mac',
      projects: [
        t3Project('mac-gamma', repository('repo/gamma')),
        t3Project('mac-alpha', repository('repo/alpha')),
      ],
      providers: [claude(), codex()],
    });
  }

  static async start({ access, bridge }: LiveBenchOptions = {}): Promise<LiveBench> {
    const t3 = await FakeT3Server.start();
    onTestFinished(() => t3.stop());
    const bench = new LiveBench(t3);
    onTestFinished(() => bench.harness.stop());
    await bench.signIn(access);
    await bench.harness.start({
      ...bench.services(),
      localFolders: null,
      deferAfterMs: 2_000,
      ...bridge,
    });
    return bench;
  }

  signIn(access: FakeAccess = 'auto-accept-edits'): Promise<void> {
    return this.store.save({
      accessToken: this.t3.issueToken(access),
      expiresAt: '2027-01-28T10:00:00.000Z',
      environmentId: LOCAL,
      resource: this.t3.mcpUrl,
      grantedMode: access,
    });
  }

  open(id = '71', text = 'prosím pozri'): Promise<ResponseView> {
    return this.harness.send(checkCommand(discordMessage(id, text)));
  }

  get launches(): Record<string, unknown>[] {
    return this.t3.callsTo(LAUNCH);
  }

  private services(): Pick<DiscordBridgeOptions, 'directory' | 'launcher' | 'registry'> {
    const { clock } = this.harness;
    const { mcpUrl } = this.t3;
    const sessions = new T3SessionService({ mcpUrl, store: this.store, clock });
    const client = new T3McpClient({ mcpUrl, tokens: sessions, launchTimeoutMs: 1_000 });
    const directory = new CachedAgentDirectory({ client, sessions, clock, localLabel: 'Linux' });
    return {
      directory,
      registry: new ProjectRegistrar({ client, sessions, lists: directory }),
      launcher: new LaunchService({
        client,
        sessions,
        records: this.records,
        clock,
        images: new ImageAttacher(client, new HttpsFileFetcher({ allowedHosts: {} })),
        delay: () => Promise.resolve(),
      }),
    };
  }
}
