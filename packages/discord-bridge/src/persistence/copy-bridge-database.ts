import { randomUUID } from 'node:crypto';
import { copyFile, constants, link, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import { hasErrorCode, isMissing } from '../secrets/file-access';
import { ensurePrivateDirectory } from '../secrets/private-directory';
import { DATABASE_FILE, openBridgeDatabase } from './bridge-database';

export interface DatabaseCopy {
  readonly from: string;
  readonly to: string;
  readonly migrationsFolder?: string;
}

const copyIfPresent = async (from: string, to: string): Promise<boolean> => {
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

const keepExisting = (error: unknown): void => {
  if (!hasErrorCode(error, 'EEXIST')) {
    throw error;
  }
};

export const copyBridgeDatabase = async ({
  from,
  to,
  migrationsFolder,
}: DatabaseCopy): Promise<void> => {
  const staging = join(to, `import-${randomUUID()}`);
  await ensurePrivateDirectory(to);
  await ensurePrivateDirectory(staging);
  try {
    const staged = join(staging, DATABASE_FILE);
    if (!(await copyIfPresent(join(from, DATABASE_FILE), staged))) {
      return;
    }
    await copyIfPresent(join(from, `${DATABASE_FILE}-wal`), `${staged}-wal`);
    const database = await openBridgeDatabase(staging, migrationsFolder).catch(() => {
      throw new ConfigurationError(
        `Databázu z ${from} sa nepodarilo prevziať. Pôvodné súbory ostali bez zmeny.`,
      );
    });
    database.close();
    await link(staged, join(to, DATABASE_FILE)).catch(keepExisting);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
};
