import { is, type TablesRelationalConfig } from 'drizzle-orm';
import { SQLiteSession, SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import type { SnippetBuilder } from './backfill-html-snippets';
import { type BundledMigrations, readBundledMigrations } from './bundled-migrations-format';
import { runPostMigrationSteps } from './run-post-migration-steps';
import type { RelayDb, SqliteDatabase } from './sqlite-database';

export interface MigrateBundledOptions {
  readonly migrations: BundledMigrations;
  readonly snippetBuilder: SnippetBuilder;
}

type SyncSession = SQLiteSession<'sync', unknown, Record<string, unknown>, TablesRelationalConfig>;

const isSyncSession = (db: RelayDb, session: unknown): session is SyncSession =>
  Reflect.get(db, 'resultKind') === 'sync' && is(session, SQLiteSession);

const drizzleInternals = (db: RelayDb) => {
  const dialect: unknown = Reflect.get(db, 'dialect');
  const session: unknown = Reflect.get(db, 'session');
  if (!is(dialect, SQLiteSyncDialect) || !isSyncSession(db, session)) {
    throw new Error('The database does not expose a synchronous Drizzle SQLite session');
  }
  return { dialect, session };
};

export const migrateBundled = (database: SqliteDatabase, options: MigrateBundledOptions): void => {
  const { dialect, session } = drizzleInternals(database.db);
  dialect.migrate(readBundledMigrations(options.migrations), session);
  runPostMigrationSteps(database, options.snippetBuilder);
};
