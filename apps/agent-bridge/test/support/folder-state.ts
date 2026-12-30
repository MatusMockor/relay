import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export type FolderState = Readonly<Record<string, string>>;

const describe = async (path: string): Promise<string> => {
  const { mode, mtimeNs, size } = await lstat(path, { bigint: true });
  return [mode, size, mtimeNs].join(' ');
};

const entriesOf = async (folder: string): Promise<string[]> => {
  const entries = await readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(folder, entry.name);
      return entry.isDirectory() ? entriesOf(path) : [path];
    }),
  );
  return [folder, ...nested.flat()];
};

export const stateOf = async (folder: string): Promise<FolderState> => {
  const paths = (await entriesOf(folder)).sort();
  return Object.fromEntries(
    await Promise.all(paths.map(async (path) => [path, await describe(path)] as const)),
  );
};
