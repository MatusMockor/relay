import { chmodSync, mkdtempSync, rmSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { JournalFolder } from '../../src/features/compose/journal-files';

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

const exists = async (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  );

export class NodeJournalFolder implements JournalFolder {
  crashBeforeRename = false;
  refuseWrite: ((text: string) => boolean) | null = null;
  private heldWrites: Promise<void> | null = null;

  constructor(readonly path: string) {}

  async names(): Promise<readonly string[]> {
    return readdir(this.path).catch((error: unknown) => {
      expect(isMissing(error)).toBe(true);
      return [];
    });
  }

  async readText(name: string): Promise<string | null> {
    return readFile(join(this.path, name), 'utf8').catch((error: unknown) => {
      expect(isMissing(error)).toBe(true);
      return null;
    });
  }

  async writeText(name: string, text: string): Promise<void> {
    await this.heldWrites;
    if (this.refuseWrite?.(text) === true) {
      return Promise.reject(new Error('The disk refused the write'));
    }
    await mkdir(this.path, { recursive: true });
    await writeFile(join(this.path, name), text);
  }

  async renameNew(from: string, to: string): Promise<void> {
    if (this.crashBeforeRename) {
      return Promise.reject(new Error('The app was killed before the rename'));
    }
    if (await exists(join(this.path, to))) {
      return Promise.reject(new Error(`${to} already exists`));
    }
    await rename(join(this.path, from), join(this.path, to));
  }

  async delete(name: string): Promise<void> {
    await rm(join(this.path, name), { force: true });
  }

  holdWrites(): () => void {
    let release = (): void => undefined;
    this.heldWrites = new Promise((resolve) => {
      release = () => {
        this.heldWrites = null;
        resolve();
      };
    });
    return release;
  }

  makeReadOnly(): void {
    chmodSync(this.path, 0o555);
  }

  makeWritable(): void {
    chmodSync(this.path, 0o755);
  }
}

export interface TempJournalFolder {
  readonly folder: NodeJournalFolder;
  readonly cleanup: () => void;
}

export const tempJournalFolder = (): TempJournalFolder => {
  const path = mkdtempSync(join(tmpdir(), 'relay-journal-'));
  const folder = new NodeJournalFolder(path);
  return {
    folder,
    cleanup: () => {
      folder.makeWritable();
      rmSync(path, { recursive: true, force: true });
    },
  };
};
