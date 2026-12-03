import { fileURLToPath } from 'node:url';
import { migrate as runDrizzleMigrations } from 'drizzle-orm/better-sqlite3/migrator';
import type { SnippetBuilder } from './backfill-html-snippets';
import type { NodeSqliteDatabase } from './open-database';
import { runPostMigrationSteps } from './run-post-migration-steps';

export const SQLITE_MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

export interface MigrateOptions {
  readonly migrationsFolder?: string;
  readonly snippetBuilder?: SnippetBuilder;
}

export const migrate = (database: NodeSqliteDatabase, options: MigrateOptions = {}): void => {
  runDrizzleMigrations(database.db, {
    migrationsFolder: options.migrationsFolder ?? SQLITE_MIGRATIONS_FOLDER,
  });
  runPostMigrationSteps(database, options.snippetBuilder);
};
