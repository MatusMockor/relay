import { backfillHtmlSnippets, type SnippetBuilder } from './backfill-html-snippets';
import { backfillNormalizedSubjects } from './backfill-normalized-subjects';
import { repairLabelNameKeys } from './repair-label-name-keys';
import type { SqliteDatabase } from './sqlite-database';

export const runPostMigrationSteps = (
  database: SqliteDatabase,
  snippetBuilder: SnippetBuilder | undefined,
): void => {
  backfillNormalizedSubjects(database);
  repairLabelNameKeys(database);
  if (snippetBuilder !== undefined) {
    backfillHtmlSnippets(database, snippetBuilder);
  }
};
