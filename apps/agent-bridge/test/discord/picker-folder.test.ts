import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness } from './support/bridge-harness';
import { checkCommand, discordMessage } from './support/interactions';
import { LAPTOP, LOCAL, project } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

const folders = (root: string, names: string[]) =>
  names.map((name) => ({ path: `${root}/${name}`, name }));

const shop = (environmentId: string, root: string, names: string[]) =>
  project(environmentId, `${environmentId}-shop`, {
    title: 'Obchod',
    workspaceRoot: root,
    folders: folders(root, names),
  });

describe('folders in the picker', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    harness.directory.projectLists.set(LOCAL, [
      project(LOCAL, 'scratch', {
        title: 'No project',
        workspaceRoot: '/home/me/.t3/scratch',
        isScratch: true,
        updatedAt: '2026-12-29T00:00:00Z',
      }),
      shop(LOCAL, '/home/me/shop', ['api', 'web']),
      project(LOCAL, 'api', { title: 'api', repositoryKey: 'git/api' }),
      project(LOCAL, 'other', { title: 'Obchod', workspaceRoot: '/home/me/old/shop' }),
    ]);
    harness.directory.projectLists.set(LAPTOP, [shop(LAPTOP, '/Users/me/shop', ['docs', 'web'])]);
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', 'prosím pozri')));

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
    expect(harness.launcher.requests[0]?.choice).toMatchObject({
      projectId: 'api',
      folderPath: null,
    });
  });

  it('describes a tracked folder that is the project itself', async () => {
    const itself = { path: '/home/me/tools', name: 'tools' };
    harness.directory.projectLists.set(LOCAL, [
      project(LOCAL, 'tools', { title: 'tools', workspaceRoot: itself.path, folders: [itself] }),
    ]);

    const view = await harness.choose(await open(), 'project', 'tools');

    expect(view.options('folder')[1]).toMatchObject({ label: 'tools', description: '…/me/tools' });
  });

  it('starts in the chosen folder and preselects it next time', async () => {
    const web = await harness.choose(await openShop(), 'folder', 'web');
    await harness.launch(web, 'Spustiť');

    expect(harness.launcher.requests[0]?.choice.folderPath).toBe('/home/me/shop/web');
    const next = await harness.send(checkCommand(discordMessage('62', 'ďalšia')));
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

  it('keeps the folder by its name on another machine', async () => {
    const web = await harness.choose(await openShop(), 'folder', 'web');
    const mac = await harness.choose(web, 'machine', 'Mac (offline)');
    expect(mac.selected('project')).toBe('Obchod');
    expect(mac.selected('folder')).toBe('web');
    expect(mac.text).not.toContain('Skontroluj');

    const api = await harness.choose(await openShop(), 'folder', 'api');
    const withoutApi = await harness.choose(api, 'machine', 'Mac (offline)');
    expect(withoutApi.selected('folder')).toBe('Celý projekt');
    expect(withoutApi.text).toContain('Skontroluj: priečinok.');
  });

  it('preselects the scratch project only after it was used', async () => {
    const chosen = await harness.choose(await open(), 'project', 'Bez projektu');
    await harness.launch(chosen, 'Spustiť');

    const next = await harness.send(checkCommand(discordMessage('62', 'ďalšia')));

    expect(next.selected('project')).toBe('Bez projektu');
  });

  it('pages many folders', async () => {
    const names = Array.from({ length: 40 }, (_, index) => `repo-${index}`);
    harness.directory.projectLists.set(LOCAL, [shop(LOCAL, '/home/me/shop', names)]);
    const first = await harness.choose(await open(), 'project', 'Obchod');
    expect(first.options('folder')).toHaveLength(25);

    const second = await harness.choose(first, 'folder', 'Ďalšie...');
    const last = await harness.choose(second, 'folder', 'repo-39');

    expect(last.selected('folder')).toBe('repo-39');
  });
});
