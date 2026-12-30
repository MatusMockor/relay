import { cp, mkdir, readdir, realpath, symlink } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHECKOUT = fileURLToPath(new URL('../../../..', import.meta.url));
const APP = join('apps', 'agent-bridge');
const WRITTEN_BY_TOOLS: ReadonlySet<string> = new Set([
  '.bin',
  '.cache',
  '.turbo',
  '.vite',
  '.vite-temp',
]);

const linkedPackages = async (checkout: string, folder: string): Promise<string[]> => {
  const links = join(checkout, folder, 'node_modules', '@relay');
  const names = await readdir(links).catch(() => []);
  const targets = await Promise.all(names.map((name) => realpath(join(links, name))));
  return targets.map((target) => relative(checkout, target));
};

const withDependencies = async (checkout: string, first: string): Promise<ReadonlySet<string>> => {
  const folders = new Set([first]);
  for (const folder of folders) {
    (await linkedPackages(checkout, folder)).forEach((linked) => folders.add(linked));
  }
  return folders;
};

export const copyCheckout = async (to: string): Promise<string> => {
  const checkout = await realpath(CHECKOUT);
  await mkdir(to);
  for (const folder of await withDependencies(checkout, APP)) {
    await cp(join(checkout, folder), join(to, folder), {
      recursive: true,
      verbatimSymlinks: true,
      filter: (path) => !WRITTEN_BY_TOOLS.has(basename(path)),
    });
  }
  await symlink(join(checkout, 'node_modules'), join(to, 'node_modules'));
  return join(to, APP);
};
