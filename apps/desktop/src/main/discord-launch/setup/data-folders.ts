import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import type { DiscordSettingsStore } from './discord-settings-store';

const FolderSchema = z.uuid();
const UNFINISHED = '.unfinished';
const FOLDER_MODE = 0o700;

export class DataFolders {
  private recovery: Promise<void> | null = null;

  constructor(
    private readonly baseDir: string,
    private readonly settings: Pick<DiscordSettingsStore, 'load'>,
  ) {}

  pathOf(folder: string): string {
    return join(this.baseDir, folder);
  }

  fresh(): string {
    return randomUUID();
  }

  async stage(fill: (path: string) => Promise<void>): Promise<string> {
    await this.recover();
    const folder = this.fresh();
    await mkdir(this.baseDir, { recursive: true, mode: FOLDER_MODE });
    await writeFile(this.markerOf(folder), '', { flag: 'wx' });
    try {
      await fill(this.pathOf(folder));
      return folder;
    } catch (error) {
      await this.discard(folder);
      throw error;
    }
  }

  async discard(folder: string): Promise<void> {
    await rm(this.pathOf(folder), { recursive: true, force: true });
    await this.keep(folder);
  }

  keep(folder: string): Promise<void> {
    return rm(this.markerOf(folder), { force: true });
  }

  recover(): Promise<void> {
    this.recovery ??= this.finishInterrupted().catch((error: unknown) => {
      this.recovery = null;
      throw error;
    });
    return this.recovery;
  }

  private async finishInterrupted(): Promise<void> {
    const unfinished = await this.unfinished();
    if (unfinished.length === 0) {
      return;
    }
    const used = (await this.settings.load())?.dataFolder;
    for (const folder of unfinished) {
      await (folder === used ? this.keep(folder) : this.discard(folder));
    }
  }

  private async unfinished(): Promise<string[]> {
    const names = await readdir(this.baseDir).catch(() => []);
    return names
      .filter((name) => name.endsWith(UNFINISHED))
      .map((name) => name.slice(0, -UNFINISHED.length))
      .filter((folder) => FolderSchema.safeParse(folder).success);
  }

  private markerOf(folder: string): string {
    return join(this.baseDir, `${folder}${UNFINISHED}`);
  }
}
