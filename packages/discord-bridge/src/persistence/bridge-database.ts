import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readStats } from '../secrets/file-access';
import { checkPrivateDirectory, ensurePrivateDirectory } from '../secrets/private-directory';
import { checkPrivateFile, ensurePrivateFile } from '../secrets/private-file';
import { retryWhileBusy } from './retry-while-busy';

export type BridgeDb = BetterSQLite3Database;

export interface BridgeDatabase {
  readonly db: BridgeDb;
  close(): void;
}

export const DATABASE_FILE = 'agent-bridge.sqlite';
const SIDE_FILE_SUFFIXES = ['-wal', '-shm', '-journal'] as const;
const LOCK_WAIT_MS = 25;
const DEFAULT_MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

const connect = (path: string, migrationsFolder: string): BridgeDatabase => {
  const sqlite = new Database(path, { timeout: LOCK_WAIT_MS });
  try {
    sqlite.pragma('journal_mode = WAL');
    const db = drizzle({ client: sqlite });
    migrate(db, { migrationsFolder });
    return {
      db,
      close: () => {
        sqlite.close();
      },
    };
  } catch (error) {
    sqlite.close();
    throw error;
  }
};

const checkSideFiles = async (path: string): Promise<void> => {
  for (const suffix of SIDE_FILE_SUFFIXES) {
    await checkPrivateFile(`${path}${suffix}`);
  }
};

export const openBridgeDatabase = async (
  dataDir: string,
  migrationsFolder: string = DEFAULT_MIGRATIONS_FOLDER,
): Promise<BridgeDatabase> => {
  await ensurePrivateDirectory(dataDir);
  const path = join(dataDir, DATABASE_FILE);
  await ensurePrivateFile(path);
  await checkSideFiles(path);
  return retryWhileBusy(() => connect(path, migrationsFolder));
};

const readOnce = <Value>(path: string, read: (db: BridgeDb) => Value): Value => {
  const sqlite = new Database(path, {
    readonly: true,
    fileMustExist: true,
    timeout: LOCK_WAIT_MS,
  });
  try {
    return read(drizzle({ client: sqlite }));
  } finally {
    sqlite.close();
  }
};

export const readBridgeDatabase = async <Value>(
  dataDir: string,
  read: (db: BridgeDb) => Value,
): Promise<Value | null> => {
  const path = join(dataDir, DATABASE_FILE);
  await checkPrivateDirectory(dataDir);
  if ((await readStats(path, lstat)) === null) {
    return null;
  }
  await checkPrivateFile(path);
  await checkSideFiles(path);
  return retryWhileBusy(() => readOnce(path, read));
};
