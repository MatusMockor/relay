import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { T3Session, T3SessionStore } from '@relay/agent-launch';
import { z } from 'zod';
import { ConfigurationError } from '../config/configuration-error';
import { checkPrivateDirectory } from './private-directory';
import { readPrivateFile, writePrivateFile } from './private-file';

const SESSION_FILE = 't3-session.json';

export const T3SessionSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
  environmentId: z.string().min(1),
  resource: z.string().default(''),
  grantedMode: z.enum([
    'read-only',
    'approval-required',
    'auto-accept-edits',
    'auto',
    'full-access',
  ]),
}) satisfies z.ZodType<T3Session>;

const parseJson = (content: string): unknown => {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
};

export class FileT3SessionStore implements T3SessionStore {
  private readonly path: string;

  constructor(private readonly dataDir: string) {
    this.path = join(dataDir, SESSION_FILE);
  }

  async load(): Promise<T3Session | null> {
    await checkPrivateDirectory(this.dataDir);
    const content = await readPrivateFile(this.path);
    if (content === null) {
      return null;
    }
    const session = T3SessionSchema.safeParse(parseJson(content));
    if (!session.success) {
      throw new ConfigurationError(
        `Súbor ${this.path} je poškodený. Prihlás sa znova: agent-bridge t3-sign-in`,
      );
    }
    return session.data;
  }

  save(session: T3Session): Promise<void> {
    return writePrivateFile(this.path, `${JSON.stringify(session)}\n`);
  }

  clear(): Promise<void> {
    return rm(this.path, { force: true });
  }
}
