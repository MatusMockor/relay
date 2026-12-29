import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';

const PRIVATE_FILE_MODE = 0o600;
const PRIVATE_DIRECTORY_MODE = 0o700;
const ACCESS_FOR_OTHERS = 0o077;

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

export const readPrivateFile = async (path: string): Promise<string | null> => {
  const file = await open(path, 'r').catch((error: unknown) => {
    if (isMissing(error)) {
      return null;
    }
    throw new ConfigurationError(`Súbor ${path} sa nedá prečítať.`);
  });
  if (file === null) {
    return null;
  }
  try {
    const { mode } = await file.stat();
    if ((mode & ACCESS_FOR_OTHERS) !== 0) {
      throw new ConfigurationError(
        `Súbor ${path} môžu čítať aj iní používatelia. Spusti: chmod 600 "${path}"`,
      );
    }
    return await file.readFile('utf8');
  } finally {
    await file.close();
  }
};

export const writePrivateFile = async (path: string, content: string): Promise<void> => {
  await mkdir(dirname(path), { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    const file = await open(temporaryPath, 'wx', PRIVATE_FILE_MODE);
    try {
      await file.writeFile(content, 'utf8');
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporaryPath, path);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
};
