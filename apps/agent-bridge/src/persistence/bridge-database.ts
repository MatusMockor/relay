import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { type BetterSQLite3Database, drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

export type BridgeDb = BetterSQLite3Database;

export interface BridgeDatabase {
  readonly db: BridgeDb;
  close(): void;
}

const DATABASE_FILE = 'agent-bridge.sqlite';
const BUSY_TIMEOUT_MS = 5_000;
const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

export const openBridgeDatabase = (dataDir: string): BridgeDatabase => {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const sqlite = new Database(join(dataDir, DATABASE_FILE));
  try {
    sqlite.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
    sqlite.pragma('journal_mode = WAL');
    const db = drizzle({ client: sqlite });
    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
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
