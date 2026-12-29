import { randomUUID } from 'node:crypto';
import { lstat, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ConfigurationError } from '../config/configuration-error';
import { isSameFile, readStats } from '../secrets/file-access';
import { DATABASE_FILE, openBridgeDatabase } from './bridge-database';
import { withDatabaseCopy } from './database-copy';

export interface DatabaseImport {
  readonly from: string;
  readonly to: string;
  readonly migrationsFolder?: string;
}

export interface ImportedDatabase {
  undo(): Promise<void>;
}

const NOTHING_IMPORTED: ImportedDatabase = { undo: () => Promise.resolve() };

const setAside = async (directory: string, migrationsFolder?: string): Promise<string | null> => {
  const current = join(directory, DATABASE_FILE);
  if ((await readStats(current, lstat)) === null) {
    return null;
  }
  const database = await openBridgeDatabase(directory, migrationsFolder);
  database.close();
  const aside = join(directory, `before-import-${randomUUID()}.sqlite`);
  await rename(current, aside);
  return aside;
};

export const importBridgeDatabase = async ({
  from,
  to,
  migrationsFolder,
}: DatabaseImport): Promise<ImportedDatabase> => {
  if (await isSameFile(from, to)) {
    throw new ConfigurationError(
      `Služba z terminálu má údaje v ${to}, kde ich má Relay. Nastav jej v AGENT_BRIDGE_DATA_DIR iný priečinok.`,
    );
  }
  const target = join(to, DATABASE_FILE);
  const imported = await withDatabaseCopy(
    { from, workDir: to, migrationsFolder },
    async (copy, path): Promise<ImportedDatabase> => {
      copy.close();
      const aside = await setAside(to, migrationsFolder);
      await rename(path, target);
      return {
        undo: async () => {
          await rm(target, { force: true });
          if (aside !== null) {
            await rename(aside, target);
          }
        },
      };
    },
  );
  return imported ?? NOTHING_IMPORTED;
};
