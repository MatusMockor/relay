import { readdir, realpath } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { normalizeWorkspaceRoot } from '@relay/agent-launch';
import type { FolderBrowser, FolderListing } from '../discord';

const isHidden = (name: string): boolean => name.startsWith('.');

const isVisibleInside = (home: string, path: string): boolean => {
  const inside = relative(home, path);
  return inside === '' || !inside.split(sep).some(isHidden);
};

export class LocalFolders implements FolderBrowser {
  constructor(private readonly home: string) {}

  async open(path: string | null): Promise<FolderListing | null> {
    try {
      const home = await realpath(this.home);
      const folder = await realpath(path ?? home);
      if (!isVisibleInside(home, folder)) {
        return null;
      }
      return {
        path: folder,
        parent: folder === home ? null : dirname(folder),
        folders: await this.foldersIn(folder),
      };
    } catch {
      return null;
    }
  }

  private async foldersIn(folder: string): Promise<string[]> {
    const entries = await readdir(folder, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory() && !isHidden(entry.name))
      .map(({ name }) => name)
      .filter((name) => normalizeWorkspaceRoot(join(folder, name)) !== null)
      .sort((left, right) => left.localeCompare(right, 'sk', { numeric: true }));
  }
}
