import { sql } from 'drizzle-orm';
import type { SqliteDatabase } from './sqlite-database';

export const POST_MIGRATION_FLAGS = {
  normalizedSubjects: 1 << 0,
  labelNameKeys: 1 << 1,
  htmlSnippets: 1 << 2,
} as const;

export const readPostMigrationFlags = (database: SqliteDatabase): number =>
  database.db.get<{ user_version: number }>(sql`pragma user_version`).user_version;

export const writePostMigrationFlags = (database: SqliteDatabase, flags: number): void => {
  database.client.exec(`pragma user_version = ${String(flags)}`);
};
