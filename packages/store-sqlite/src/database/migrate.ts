import { fileURLToPath } from 'node:url';
import { migrate as runDrizzleMigrations } from 'drizzle-orm/better-sqlite3/migrator';
import { backfillHtmlSnippets, type SnippetBuilder } from './backfill-html-snippets';
import { backfillNormalizedSubjects } from './backfill-normalized-subjects';
import { repairLabelNameKeys } from './repair-label-name-keys';
import type { NodeSqliteDatabase } from './open-database';

export const SQLITE_MIGRATIONS_FOLDER = fileURLToPath(new URL('../../drizzle', import.meta.url));

export interface MigrateOptions {
  readonly migrationsFolder?: string;
  readonly snippetBuilder?: SnippetBuilder;
}

export const migrate = (database: NodeSqliteDatabase, options: MigrateOptions = {}): void => {
  runDrizzleMigrations(database.db, {
    migrationsFolder: options.migrationsFolder ?? SQLITE_MIGRATIONS_FOLDER,
  });
  backfillNormalizedSubjects(database);
  repairLabelNameKeys(database);
  if (options.snippetBuilder !== undefined) {
    backfillHtmlSnippets(database, options.snippetBuilder);
  }
};
