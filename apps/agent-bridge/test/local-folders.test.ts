import { chmod, mkdir, realpath, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalFolders } from '../src/folders/local-folders';
import { temporaryDirectory } from './support/temporary-directory';

describe('LocalFolders', () => {
  let outside: string;
  let home: string;
  let folders: LocalFolders;

  beforeEach(async () => {
    outside = await realpath(await temporaryDirectory());
    home = join(outside, 'home');
    await mkdir(join(home, 'dev', 'shop'), { recursive: true });
    await mkdir(join(home, '.secret', 'inner'), { recursive: true });
    await mkdir(join(outside, 'other'));
    await writeFile(join(home, 'dev', 'notes.txt'), '');
    folders = new LocalFolders(home);
  });

  it('lists only the names of visible folders', async () => {
    await mkdir(join(home, 'dev', '.git'));
    await mkdir(join(home, 'dev', 'api 10'));
    await mkdir(join(home, 'dev', 'api 9'));

    expect(await folders.open(null)).toEqual({ path: home, parent: null, folders: ['dev'] });
    expect(await folders.open(join(home, 'dev'))).toEqual({
      path: join(home, 'dev'),
      parent: home,
      folders: ['api 9', 'api 10', 'shop'],
    });
  });

  it('never leaves the home folder', async () => {
    await symlink(join(outside, 'other'), join(home, 'link'));

    expect(await folders.open(outside)).toBeNull();
    expect(await folders.open(join(home, '..', 'other'))).toBeNull();
    expect(await folders.open(join(home, 'link'))).toBeNull();
    expect((await folders.open(null))?.folders).toEqual(['dev']);
  });

  it('does not open hidden, missing or unreadable folders and files', async () => {
    const locked = join(home, 'locked');
    await mkdir(locked);
    await chmod(locked, 0);

    expect(await folders.open(join(home, '.secret', 'inner'))).toBeNull();
    expect(await folders.open(join(home, 'missing'))).toBeNull();
    expect(await folders.open(join(home, 'dev', 'notes.txt'))).toBeNull();
    expect(await folders.open(locked)).toBeNull();
    await chmod(locked, 0o700);
  });
});
