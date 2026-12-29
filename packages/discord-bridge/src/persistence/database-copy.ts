import { randomUUID } from 'node:crypto';
import { constants, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import { isMissing } from '../secrets/file-access';
import { ensurePrivateDirectory } from '../secrets/private-directory';
import { checkPrivateFile } from '../secrets/private-file';
import { type BridgeDatabase, DATABASE_FILE, openBridgeDatabase } from './bridge-database';

export interface DatabaseCopy {
  readonly from: string;
  readonly to: string;
  readonly migrationsFolder?: string | undefined;
}

export interface DatabaseSource extends Omit<DatabaseCopy, 'to'> {
  readonly workDir: string;
}

const copyIfPresent = async (from: string, to: string): Promise<boolean> => {
  await checkPrivateFile(from);
  try {
    await copyFile(from, to, constants.COPYFILE_EXCL);
    return true;
  } catch (error) {
    if (isMissing(error)) {
      return false;
    }
    throw error;
  }
};

const openCopy = async ({
  from,
  migrationsFolder,
  to,
}: DatabaseCopy): Promise<BridgeDatabase | null> => {
  const [original, copy] = [join(from, DATABASE_FILE), join(to, DATABASE_FILE)];
  await ensurePrivateDirectory(to);
  if (!(await copyIfPresent(original, copy))) {
    return null;
  }
  await copyIfPresent(`${original}-wal`, `${copy}-wal`);
  return openBridgeDatabase(to, migrationsFolder).catch((): never => {
    throw new ConfigurationError(
      `Databázu z ${from} sa nepodarilo prečítať. Pôvodné súbory ostali bez zmeny.`,
    );
  });
};

export const copyBridgeDatabase = async (copy: DatabaseCopy): Promise<void> => {
  const database = await openCopy(copy);
  database?.close();
};

export const withDatabaseCopy = async <Value>(
  { workDir, ...source }: DatabaseSource,
  use: (copy: BridgeDatabase) => Promise<Value>,
): Promise<Value | null> => {
  const directory = join(workDir, `copy-${randomUUID()}`);
  await ensurePrivateDirectory(workDir);
  try {
    const copy = await openCopy({ ...source, to: directory });
    try {
      return copy && (await use(copy));
    } finally {
      copy?.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};
