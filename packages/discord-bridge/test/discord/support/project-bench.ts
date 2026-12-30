import { mkdir, realpath, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { FakeAccess, FakeT3Server } from '@relay/agent-launch/testing';
import type { FolderBrowser } from '../../../src/discord';
import { LocalFolders } from '../../../src/folders/local-folders';
import { temporaryDirectory } from '../../support/temporary-directory';
import type { BridgeHarness } from './bridge-harness';
import { submitModal } from './interactions';
import { LiveBench, t3Project } from './live-bench';
import type { ResponseView } from './response-view';

export const CREATE = 't3_project_create';
export const ADD = 'Pridať projekt…';
export const CONFIRM = 'Pridať projekt';
export const USE = 'Použiť tento priečinok';
export const ENTER_PATH = 'Zadať cestu…';
export const MODAL = 9;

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

  static async start(
    access: FakeAccess = 'full-access',
    browserFor: (folders: LocalFolders) => FolderBrowser = (folders) => folders,
  ): Promise<ProjectBench> {
    const directory = await realpath(await temporaryDirectory());
    const home = join(directory, 'home');
    await mkdir(join(home, 'dev', 'shop', 'api'), { recursive: true });
    await mkdir(join(home, 'dev', 'known'));
    await mkdir(join(home, '.hidden', 'inner'), { recursive: true });
    await mkdir(join(directory, 'outside'));
    await symlink(join(directory, 'outside'), join(home, 'link'));
    const localFolders = browserFor(new LocalFolders(home));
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

  async browseTo(...names: string[]): Promise<ResponseView> {
    let view = await this.harness.press(await this.open(), ADD);
    for (const name of names) {
      view = await this.harness.choose(view, 'add-open', name);
    }
    return view;
  }

  async onMac(): Promise<ResponseView> {
    return this.harness.choose(await this.open(), 'machine', 'Mac');
  }

  submit(modal: ResponseView, value: string): Promise<ResponseView> {
    return this.harness.send(submitModal(modal.body.data?.custom_id ?? '', value));
  }
}
