import { join } from 'node:path';
import { z } from 'zod';
import { ConfigurationError } from '../config/configuration-error';
import type { IdentifyWindow, IdentifyWindowRepository } from '../discord';
import { readPrivateFile, stagePrivateFile } from '../secrets/private-file';

const COUNT_FILE = 'discord-connections.json';

const WindowsSchema = z.record(
  z.string(),
  z.object({ startedAtMs: z.number().int(), used: z.number().int().nonnegative() }),
);

type Windows = z.infer<typeof WindowsSchema>;

const parseJson = (content: string): unknown => {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
};

export class FileIdentifyWindowRepository implements IdentifyWindowRepository {
  private readonly path: string;

  constructor(directory: string) {
    this.path = join(directory, COUNT_FILE);
  }

  async find(applicationId: string): Promise<IdentifyWindow | null> {
    const windows = await this.read();
    return windows[applicationId] ?? null;
  }

  async save(
    applicationId: string,
    { startedAtMs, used }: IdentifyWindow,
    signal: AbortSignal,
  ): Promise<void> {
    const windows = { ...(await this.read()), [applicationId]: { startedAtMs, used } };
    const staged = await stagePrivateFile(this.path, `${JSON.stringify(windows)}\n`);
    try {
      signal.throwIfAborted();
      await staged.commit();
    } catch (error) {
      await staged.discard();
      throw error;
    }
  }

  private async read(): Promise<Windows> {
    const content = await readPrivateFile(this.path);
    if (content === null) {
      return {};
    }
    const windows = WindowsSchema.safeParse(parseJson(content));
    if (!windows.success) {
      throw new ConfigurationError(
        `Súbor ${this.path} s počtom spojení je poškodený. Zmaž ho najskôr o 24 hodín, služba potom začne počítať znova.`,
      );
    }
    return windows.data;
  }
}
