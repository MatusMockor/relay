import { mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import type { FakeAccess, FakeT3Server } from '@relay/agent-launch/testing';
import { LocalFolders } from '../../../src/folders/local-folders';
import { temporaryDirectory } from '../../support/temporary-directory';
import type { BridgeHarness } from './bridge-harness';
import { submitModal } from './interactions';
import { LiveBench, t3Project } from './live-bench';
import type { ResponseView } from './response-view';

export const CREATE = 't3_project_create';

export class ProjectBench {
  readonly t3: FakeT3Server;
  readonly harness: BridgeHarness;

  private constructor(
    readonly live: LiveBench,
    readonly home: string,
  ) {
    this.t3 = live.t3;
    this.harness = live.harness;
  }

  static async start(access: FakeAccess = 'full-access'): Promise<ProjectBench> {
    const home = await realpath(await temporaryDirectory());
    await mkdir(join(home, 'dev', 'shop', 'api'), { recursive: true });
    await mkdir(join(home, 'dev', 'known'));
    const localFolders = new LocalFolders(home);
    const live = await LiveBench.start({ access, bridge: { localFolders } });
    const bench = new ProjectBench(live, home);
    live.mac.access = 'full-access';
    live.mac.projects = [t3Project('mac', { workspaceRoot: '/work/example' })];
    bench.t3.state.local.projects = [
      t3Project('known', { title: 'Známy', workspaceRoot: bench.path('dev', 'known') }),
    ];
    return bench;
  }

  path(...names: string[]): string {
    return join(this.home, ...names);
  }

  open(): Promise<ResponseView> {
    return this.live.open();
  }

  submit(modal: ResponseView, value: string): Promise<ResponseView> {
    return this.harness.send(submitModal(modal.body.data?.custom_id ?? '', value));
  }
}
