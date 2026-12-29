import { describe, expect, it } from 'vitest';
import { folderByPath, type LaunchProject, needsFolder, sameFolderIn, sameProjectIn } from '../src';
import { toLaunchProject } from '../src/directory/project-mapper';
import { fakeProject } from './support';

const on = (environmentId: string, overrides: Parameters<typeof fakeProject>[0]): LaunchProject =>
  toLaunchProject(environmentId, fakeProject(overrides));

const repository = (canonicalKey: string) => ({ repositoryIdentity: { canonicalKey } });
const withoutRepository = { repositoryIdentity: null };

describe('the same project on another machine', () => {
  it('is the one with the same repository, with the same title first', () => {
    const wanted = on('a', { title: 'Obchod', ...repository('git/shop') });
    const projects = [
      on('b', { id: 'title', title: 'Obchod', ...repository('git/other') }),
      on('b', { id: 'copy', title: 'Kópia', ...repository('git/shop') }),
      on('b', { id: 'same', title: 'Obchod', ...repository('git/shop') }),
    ];

    expect(sameProjectIn(projects, wanted)?.projectId).toBe('same');
    expect(sameProjectIn(projects.slice(0, 2), wanted)?.projectId).toBe('copy');
    expect(sameProjectIn(projects.slice(0, 1), wanted)).toBeNull();
  });

  it('is not guessed among several checkouts of one repository', () => {
    const wanted = on('a', { title: 'Obchod', ...repository('git/shop') });
    const copies = ['one', 'two'].map((id) =>
      on('b', { id, title: 'Kópia', workspaceRoot: `/x/${id}`, ...repository('git/shop') }),
    );

    expect(sameProjectIn(copies, wanted)).toBeNull();
  });

  it('is not guessed among several projects of the same name', () => {
    const shop = (root: string, id = root) =>
      on('b', { id, title: 'Obchod', workspaceRoot: root, ...withoutRepository });

    expect(sameProjectIn([shop('/x/shop'), shop('/y/shop')], shop('/z/shop'))).toBeNull();
  });

  it('is never a repository when the wanted one has none', () => {
    const wanted = on('a', { title: 'Obchod', workspaceRoot: '/x/shop', ...withoutRepository });
    const other = on('b', { title: 'Obchod', workspaceRoot: '/y/shop', ...repository('git/shop') });

    expect(sameProjectIn([other], wanted)).toBeNull();
    expect(sameProjectIn([wanted], other)).toBeNull();
  });

  it('needs the same title and folder name when it has no repository', () => {
    const wanted = on('a', { title: 'Obchod', workspaceRoot: '/x/shop', ...withoutRepository });
    const elsewhere = { title: 'Obchod', ...withoutRepository };
    const projects = [
      on('b', { id: 'other', workspaceRoot: '/y/shop-old', ...elsewhere }),
      on('b', { id: 'same', workspaceRoot: 'C:\\work\\shop\\', ...elsewhere }),
    ];

    expect(sameProjectIn(projects, wanted)?.projectId).toBe('same');
    expect(sameProjectIn(projects.slice(0, 1), wanted)).toBeNull();
  });

  it('is not guessed by the title when the folder is not known', () => {
    const shop = (environmentId: string) => ({
      ...on(environmentId, { title: 'Obchod', ...withoutRepository }),
      workspaceRoot: null,
    });

    expect(sameProjectIn([shop('b')], shop('a'))).toBeNull();
  });

  it('is the scratch project only for the scratch project', () => {
    const scratch = { title: 'No project', workspaceRoot: '/x/.t3/scratch', ...withoutRepository };
    const projects = [on('b', { id: 'scratch', ...scratch, workspaceRoot: '/y/.t3/scratch/' })];

    expect(sameProjectIn(projects, on('a', scratch))?.projectId).toBe('scratch');
    expect(
      sameProjectIn(projects, on('a', { ...scratch, workspaceRoot: '/x/scratch' })),
    ).toBeNull();
  });
});

describe('folders of a project', () => {
  it('keep a backslash in a POSIX name', () => {
    const folder = (path: string) => ({ path, name: 'api' });
    const project = { workspaceRoot: '/y', folders: [folder('/y/client/api')] };
    const from = { workspaceRoot: '/x' };

    expect(sameFolderIn(project, from, folder('/x/client/api'))).toEqual(folder('/y/client/api'));
    expect(sameFolderIn(project, from, folder('/x/client\\api'))).toBeNull();
  });

  const trackedFolders = [
    { path: '/work/shop/api', name: 'api', discovered: true },
    { path: '/work/shop/web', name: 'web' },
  ];

  it('are kept with their name and path, but not for the scratch project', () => {
    const shop = on('a', { workspaceRoot: '/work/shop', trackedFolders });
    const scratch = on('a', { workspaceRoot: '/home/.t3/scratch', trackedFolders });

    expect(folderByPath(shop, '/work/shop/web')).toEqual({ path: '/work/shop/web', name: 'web' });
    expect(scratch).toMatchObject({ isScratch: true, folders: [] });
  });

  it('are the same on another machine only at the same place of the project', () => {
    const tracked = (root: string, paths: string[]): LaunchProject =>
      on('b', {
        workspaceRoot: root,
        trackedFolders: paths.map((path) => ({ path: `${root}${path}`, name: 'api' })),
      });
    const wanted = { path: '/work/shop/client/api', name: 'api' };
    const from = on('a', { workspaceRoot: '/work/shop' });
    const windows = tracked('C:\\dev\\shop', ['\\internal\\api', '\\client\\api']);

    expect(sameFolderIn(windows, from, wanted)?.path).toBe('C:\\dev\\shop\\client\\api');
    expect(sameFolderIn(tracked('/x', ['/internal/api']), from, wanted)).toBeNull();
    expect(
      sameFolderIn(tracked('/x', ['/client/api']), from, { path: '/else/client/api', name: 'api' }),
    ).toBeNull();
  });

  it.each([
    ['fix', null, 2, true],
    ['fix', '/work/shop/api', 2, false],
    ['fix', null, 1, false],
    ['check', null, 2, false],
    [null, null, 2, false],
  ] as const)('need a choice for %s in %s of %i: %s', (action, folderPath, count, expected) => {
    const project = on('a', {
      ...withoutRepository,
      trackedFolders: trackedFolders.slice(0, count),
    });

    expect(needsFolder(project, folderPath, action)).toBe(expected);
  });
});
