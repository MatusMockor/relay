import { type FileHandle, open, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { ConfigurationError } from '../config/configuration-error';
import { isBusy } from '../persistence/retry-while-busy';
import { hasErrorCode } from '../secrets/file-access';
import { ensurePrivateDirectory } from '../secrets/private-directory';
import { checkPrivateFile } from '../secrets/private-file';

const LOCK_FILE = 'agent-bridge.lock';
const LOCK_VERSION = 1;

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

const holdExclusively = (path: string, directory: string): InstanceLock => {
  const holder = new Database(path, { timeout: 0 });
  try {
    holder.pragma('locking_mode = EXCLUSIVE');
    holder.pragma(`user_version = ${String(LOCK_VERSION)}`);
  } catch (error) {
    holder.close();
    if (isBusy(error)) {
      throw new AlreadyRunningError(directory);
    }
    throw error;
  }
  return {
    release: () => {
      holder.close();
    },
  };
};

const lockDirectory = async (directory: string): Promise<InstanceLock> => {
  const path = join(directory, LOCK_FILE);
  await createMissing(path);
  await checkPrivateFile(path);
  return holdExclusively(path, directory);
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
