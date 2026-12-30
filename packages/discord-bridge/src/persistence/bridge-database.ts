import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { ensurePrivateDirectory } from '../secrets/private-directory';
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

export const openBridgeDatabase = async (
  dataDir: string,
  migrationsFolder: string = DEFAULT_MIGRATIONS_FOLDER,
): Promise<BridgeDatabase> => {
  await ensurePrivateDirectory(dataDir);
  const path = join(dataDir, DATABASE_FILE);
  await ensurePrivateFile(path);
  for (const suffix of SIDE_FILE_SUFFIXES) {
    await checkPrivateFile(`${path}${suffix}`);
  }
  return retryWhileBusy(() => connect(path, migrationsFolder));
};
