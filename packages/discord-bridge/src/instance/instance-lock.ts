import { type FileHandle, open, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import { holdExclusively } from '../persistence/exclusive-file';
import { hasErrorCode } from '../secrets/file-access';
import { ensurePrivateDirectory } from '../secrets/private-directory';
import { checkPrivateFile } from '../secrets/private-file';

const LOCK_FILE = 'agent-bridge.lock';

export interface InstanceLock {
  release(): void;
}

export class AlreadyRunningError extends ConfigurationError {
  constructor(readonly directory: string) {
    super(
      `Služba už beží nad údajmi v ${directory}, v Relay alebo z terminálu. Najprv vypni bežiacu službu, naraz môže bežať iba jedna.`,
    );
  }
}

const createMissing = async (path: string): Promise<void> => {
  const created: FileHandle | null = await open(path, 'wx', 0o600).catch((error: unknown) => {
    if (hasErrorCode(error, 'EEXIST')) {
      return null;
    }
    throw error;
  });
  await created?.close();
};

const lockDirectory = async (directory: string): Promise<InstanceLock> => {
  const path = join(directory, LOCK_FILE);
  await createMissing(path);
  await checkPrivateFile(path);
  const lock = holdExclusively(path);
  if (lock === null) {
    throw new AlreadyRunningError(directory);
  }
  return lock;
};

const releaseAll = (locks: readonly InstanceLock[]): void => {
  for (const lock of locks) {
    lock.release();
  }
};

const distinctDirectories = async (directories: readonly string[]): Promise<string[]> => {
  const real: string[] = [];
  for (const directory of directories) {
    await ensurePrivateDirectory(directory);
    real.push(await realpath(directory));
  }
  return [...new Set(real)];
};

export const acquireInstanceLock = async (
  directories: readonly string[],
): Promise<InstanceLock> => {
  const locks: InstanceLock[] = [];
  try {
    for (const directory of await distinctDirectories(directories)) {
      locks.push(await lockDirectory(directory));
    }
  } catch (error) {
    releaseAll(locks);
    throw error;
  }
  return {
    release: () => {
      releaseAll(locks);
    },
  };
};
