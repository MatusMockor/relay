import { randomUUID } from 'node:crypto';
import { constants, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import { isMissing } from '../secrets/file-access';
import { ensurePrivateDirectory } from '../secrets/private-directory';
import { checkPrivateFile } from '../secrets/private-file';
import { type BridgeDatabase, DATABASE_FILE, openBridgeDatabase } from './bridge-database';

export interface DatabaseSource {
  readonly from: string;
  readonly workDir: string;
  readonly migrationsFolder?: string | undefined;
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

const openCopy = ({ from, migrationsFolder }: DatabaseSource, directory: string) =>
  openBridgeDatabase(directory, migrationsFolder).catch((): never => {
    throw new ConfigurationError(
      `Databázu z ${from} sa nepodarilo prečítať. Pôvodné súbory ostali bez zmeny.`,
    );
  });

export const withDatabaseCopy = async <Value>(
  source: DatabaseSource,
  use: (copy: BridgeDatabase, path: string) => Promise<Value>,
): Promise<Value | null> => {
  const directory = join(source.workDir, `import-${randomUUID()}`);
  const original = join(source.from, DATABASE_FILE);
  const path = join(directory, DATABASE_FILE);
  await ensurePrivateDirectory(source.workDir);
  await ensurePrivateDirectory(directory);
  try {
    if (!(await copyIfPresent(original, path))) {
      return null;
    }
    await copyIfPresent(`${original}-wal`, `${path}-wal`);
    const copy = await openCopy(source, directory);
    try {
      return await use(copy, path);
    } finally {
      copy.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};
