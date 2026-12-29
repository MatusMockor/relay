import { mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import {
  CachedAgentDirectory,
  ProjectRegistrar,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import { fakeProject, FakeT3Server, MemoryT3SessionStore } from '@relay/agent-launch/testing';
import { onTestFinished } from 'vitest';
import { LocalFolders } from '../../../src/folders/local-folders';
import { temporaryDirectory } from '../../support/temporary-directory';
import { BridgeHarness } from './bridge-harness';
import { checkCommand, discordMessage, submitModal } from './interactions';
import { LOCAL } from './memory-agent-directory';
import type { ResponseView } from './response-view';

export const CREATE = 't3_project_create';

type Access = NonNullable<Parameters<FakeT3Server['issueToken']>[0]>;

export class ProjectBench {
  readonly harness = new BridgeHarness();

  private constructor(
    readonly t3: FakeT3Server,
    readonly home: string,
  ) {}

  static async start(access: Access = 'full-access'): Promise<ProjectBench> {
    const t3 = await FakeT3Server.start();
    onTestFinished(() => t3.stop());
    const bench = new ProjectBench(t3, await realpath(await temporaryDirectory()));
    onTestFinished(() => bench.harness.stop());
    await mkdir(join(bench.home, 'dev', 'shop', 'api'), { recursive: true });
    await mkdir(join(bench.home, 'dev', 'known'));
    t3.state.local.projects = [
      fakeProject({ title: 'Známy', workspaceRoot: join(bench.home, 'dev', 'known') }),
    ];
    await bench.connect(access);
    return bench;
  }

  path(...names: string[]): string {
    return join(this.home, ...names);
  }

  open(): Promise<ResponseView> {
    return this.harness.send(checkCommand(discordMessage('71', 'prosím pozri')));
  }

  submit(modal: ResponseView, value: string): Promise<ResponseView> {
    return this.harness.send(submitModal(modal.body.data?.custom_id ?? '', value));
  }

  private async connect(access: Access): Promise<void> {
    const { clock } = this.harness;
    const { mcpUrl } = this.t3;
    const store = new MemoryT3SessionStore({
      accessToken: this.t3.issueToken(access),
      expiresAt: '2027-01-28T10:00:00.000Z',
      environmentId: LOCAL,
      resource: mcpUrl,
      grantedMode: access,
    });
    const sessions = new T3SessionService({ mcpUrl, store, clock });
    const client = new T3McpClient({ mcpUrl, tokens: sessions });
    const directory = new CachedAgentDirectory({ client, sessions, clock });
    await this.harness.start({
      directory,
      registry: new ProjectRegistrar({ client, sessions, lists: directory }),
      localFolders: new LocalFolders(this.home),
      deferAfterMs: 2_000,
    });
  }
}
