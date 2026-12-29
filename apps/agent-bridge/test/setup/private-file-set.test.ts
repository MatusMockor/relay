import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PartialWriteError, stagePrivateFiles } from '../../src/secrets/private-file-set';
import { temporaryDirectory } from '../support/temporary-directory';

const contentsIn = (directory: string): { path: string; content: string }[] => [
  { path: join(directory, 'first'), content: 'new first' },
  { path: join(directory, 'second'), content: 'new second' },
];

describe('stagePrivateFiles', () => {
  it('shows nothing before the commit and private files after it', async () => {
    const directory = await temporaryDirectory();
    const staged = await stagePrivateFiles(contentsIn(directory));
    expect(await readdir(directory)).not.toContain('first');
    await staged.commit();

    expect((await readdir(directory)).sort()).toEqual(['first', 'second']);
    expect((await stat(join(directory, 'first'))).mode & 0o777).toBe(0o600);
  });

  it('leaves nothing behind when it is discarded', async () => {
    const directory = await temporaryDirectory();
    await (await stagePrivateFiles(contentsIn(directory))).discard();
    expect(await readdir(directory)).toEqual([]);
  });

  it('removes what it prepared when a later file is refused', async () => {
    const directory = await temporaryDirectory();
    await mkdir(join(directory, 'second'));
    await expect(stagePrivateFiles(contentsIn(directory))).rejects.toThrow('nie je obyčajný');
    expect(await readdir(directory)).toEqual(['second']);
  });

  it('puts the earlier file back when a later one cannot be replaced', async () => {
    const directory = await temporaryDirectory();
    const first = join(directory, 'first');
    await writeFile(first, 'old first', { mode: 0o600 });
    const staged = await stagePrivateFiles(contentsIn(directory));
    await mkdir(join(directory, 'second'));
    await expect(staged.commit()).rejects.toThrow('EISDIR');

    expect(await readFile(first, 'utf8')).toBe('old first');
    expect((await readdir(directory)).sort()).toEqual(['first', 'second']);
  });

  it('says so when the earlier file cannot be put back', async () => {
    const directory = await temporaryDirectory();
    const first = join(directory, 'first');
    await writeFile(first, 'old first', { mode: 0o600 });
    const staged = await stagePrivateFiles(contentsIn(directory));
    await mkdir(join(directory, 'second'));
    await chmod(directory, 0o755);
    const commit = staged.commit();

    await expect(commit).rejects.toBeInstanceOf(PartialWriteError);
    await expect(commit).rejects.toThrow(first);
  });

  it('removes the earlier file when it did not exist before', async () => {
    const directory = await temporaryDirectory();
    const staged = await stagePrivateFiles(contentsIn(directory));
    await mkdir(join(directory, 'second'));
    await expect(staged.commit()).rejects.toThrow('EISDIR');
    await rm(join(directory, 'second'), { recursive: true });
    expect(await readdir(directory)).toEqual([]);
  });
});
