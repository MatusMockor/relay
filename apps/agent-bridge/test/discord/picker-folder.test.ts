import type { FakeProject } from '@relay/agent-launch/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BridgeHarness } from './support/bridge-harness';
import { LiveBench, repository, t3Project } from './support/live-bench';
import type { ResponseView } from './support/response-view';

const folders = (root: string, names: string[]) =>
  names.map((path) => ({ path: `${root}/${path}`, name: path.split('/').at(-1) ?? path }));

const shop = (id: string, root: string, names: string[]) =>
  t3Project(id, { title: 'Obchod', workspaceRoot: root, trackedFolders: folders(root, names) });

describe('folders in the picker', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start();
    harness = bench.harness;
    bench.t3.state.local.projects = [
      t3Project('scratch', {
        title: 'No project',
        workspaceRoot: '/home/me/.t3/scratch',
        updatedAt: '2026-12-29T00:00:00Z',
      }),
      shop('shop', '/home/me/shop', ['api', 'web']),
      t3Project('api', { title: 'api', ...repository('git/api') }),
      t3Project('other', { title: 'Obchod', workspaceRoot: '/home/me/old/shop' }),
    ];
    bench.mac.projects = [shop('mac-shop', '/Users/me/shop', ['docs', 'web'])];
  });

  const open = (): Promise<ResponseView> => bench.open();

  const chooseValue = (view: ResponseView, description: string): Promise<ResponseView> => {
    const option = view.options('project').find((item) => item.description === description);
    return harness.chooseValue(view, 'project', option?.value ?? '');
  };

  const openShop = async (): Promise<ResponseView> =>
    chooseValue(await open(), 'Priečinky: 2 - …/me/shop');

  it('tells projects of the same name apart and lists the scratch project last', async () => {
    const view = await open();

    expect(view.options('project').map(({ label, description }) => [label, description])).toEqual([
      ['Obchod', 'Priečinky: 2 - …/me/shop'],
      ['api', 'git/api'],
      ['Obchod', '…/old/shop'],
      ['Bez projektu', undefined],
    ]);
    expect(view.selected('project')).toBeUndefined();
    expect(view.has('folder')).toBe(false);
  });

  it('shows the folders only for a project that has some', async () => {
    const chosen = await openShop();
    expect(chosen.options('folder').map(({ label }) => label)).toEqual([
      'Celý projekt',
      'api',
      'web',
    ]);
    expect(chosen.selected('folder')).toBe('Celý projekt');

    const api = await harness.choose(chosen, 'folder', 'api');
    expect(api.selected('folder')).toBe('api');

    const alone = await harness.choose(api, 'project', 'api');
    expect(alone.has('folder')).toBe(false);
    await harness.launch(alone, 'Spustiť');
    expect(bench.launches[0]).toMatchObject({ projectId: 'api' });
    expect(bench.launches[0]?.['message']).not.toContain('Priečinok v projekte');
  });

  it('describes a tracked folder that is the project itself', async () => {
    const itself = { path: '/home/me/tools', name: 'tools' };
    bench.t3.state.local.projects = [
      t3Project('tools', { title: 'tools', workspaceRoot: itself.path, trackedFolders: [itself] }),
    ];

    const view = await harness.choose(await open(), 'project', 'tools');

    expect(view.options('folder')[1]).toMatchObject({ label: 'tools', description: '…/me/tools' });
  });

  it('starts in the chosen folder and preselects it next time', async () => {
    const web = await harness.choose(await openShop(), 'folder', 'web');
    await harness.launch(web, 'Spustiť');

    expect(bench.launches[0]?.['message']).toContain('/home/me/shop/web');
    const next = await bench.open('72');
    expect(next.selected('project')).toBe('Obchod');
    expect(next.selected('folder')).toBe('web');
  });

  it('wants one folder for a fix in several repositories and says why', async () => {
    const fix = await harness.choose(await openShop(), 'action', 'Opraviť vo vlastnej vetve');

    expect(fix.text).toContain('Na opravu vyber jeden priečinok.');
    expect(fix.button('Spustiť').disabled).toBe(true);

    const chosen = await harness.choose(fix, 'folder', 'api');
    expect(chosen.text).not.toContain('Na opravu vyber');
    expect(chosen.button('Spustiť').disabled).toBe(false);
  });

  const onMac = async (folder: string, projects: FakeProject[]): Promise<ResponseView> => {
    bench.mac.projects = projects;
    const chosen = await harness.choose(await openShop(), 'folder', folder);
    return harness.choose(chosen, 'machine', 'Mac');
  };

  it('keeps the folder at the same place of the project on another machine', async () => {
    const mac = await onMac('web', [shop('mac', '/Users/me/shop', ['docs', 'web'])]);

    expect(mac.selected('project')).toBe('Obchod');
    expect(mac.selected('folder')).toBe('web');
    expect(mac.text).not.toContain('Skontroluj');
    expect(mac.button('Spustiť').disabled).toBe(false);
  });

  it('never takes a folder of the same name from another place', async () => {
    bench.t3.state.local.projects = [shop('shop', '/home/me/shop', ['client/api', 'web'])];

    const mac = await onMac('api', [shop('mac', '/Users/me/shop', ['internal/api', 'web'])]);

    expect(mac.selected('project')).toBe('Obchod');
    expect(mac.selected('folder')).toBeUndefined();
    expect(mac.text).toContain('Skontroluj: priečinok.');
    expect(mac.button('Spustiť').disabled).toBe(true);
    const refused = await harness.press(mac, 'Spustiť');
    expect(refused.has('folder')).toBe(true);
    expect(bench.launches).toEqual([]);

    const whole = await harness.choose(refused, 'folder', 'Celý projekt');
    expect(whole.selected('folder')).toBe('Celý projekt');
    expect(whole.button('Spustiť').disabled).toBe(false);
  });

  it('still waits for the folder after the machine changes once more', async () => {
    bench.t3.state.local.projects = [shop('shop', '/home/me/shop', ['api', 'web'])];
    const mac = await onMac('api', [shop('mac', '/Users/me/shop', ['docs', 'web'])]);

    const linux = await harness.choose(mac, 'machine', 'Linux');

    expect(linux.selected('project')).toBe('Obchod');
    expect(linux.selected('folder')).toBeUndefined();
    expect(linux.button('Spustiť').disabled).toBe(true);
  });

  it('waits for a confirmation when the project has no folders there', async () => {
    const mac = await onMac('api', [shop('mac', '/Users/me/shop', [])]);

    expect(mac.button('Spustiť').disabled).toBe(true);
    const whole = await harness.choose(mac, 'folder', 'Celý projekt');
    expect(whole.button('Spustiť').disabled).toBe(false);
  });

  it('does not guess between two projects of the same name', async () => {
    const mac = await onMac('web', [
      shop('first', '/Users/me/shop', ['web']),
      shop('second', '/Users/me/old/shop', ['web']),
    ]);

    expect(mac.selected('project')).toBeUndefined();
    expect(mac.text).toContain('Skontroluj: projekt.');
    expect(mac.button('Spustiť').disabled).toBe(true);
  });

  it('preselects the scratch project only after it was used', async () => {
    const chosen = await harness.choose(await open(), 'project', 'Bez projektu');
    await harness.launch(chosen, 'Spustiť');

    const next = await bench.open('72');

    expect(next.selected('project')).toBe('Bez projektu');
  });

  it('pages many folders', async () => {
    const names = Array.from({ length: 40 }, (_, index) => `repo-${index}`);
    bench.t3.state.local.projects = [shop('shop', '/home/me/shop', names)];
    const first = await harness.choose(await open(), 'project', 'Obchod');
    expect(first.options('folder')).toHaveLength(25);

    const second = await harness.choose(first, 'folder', 'Ďalšie...');
    const last = await harness.choose(second, 'folder', 'repo-39');

    expect(last.selected('folder')).toBe('repo-39');
  });
});
