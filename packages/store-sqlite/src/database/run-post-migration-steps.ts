import { backfillHtmlSnippets, type SnippetBuilder } from './backfill-html-snippets';
import { backfillNormalizedSubjects, hasNormalizedSubject } from './backfill-normalized-subjects';
import {
  POST_MIGRATION_FLAGS,
  readPostMigrationFlags,
  writePostMigrationFlags,
} from './post-migration-version';
import { hasNameKey, repairLabelNameKeys } from './repair-label-name-keys';
import type { SqliteDatabase } from './sqlite-database';

const hasFlag = (flags: number, bit: number): boolean => (flags & bit) === bit;

export const runPostMigrationSteps = (
  database: SqliteDatabase,
  snippetBuilder: SnippetBuilder | undefined,
): void => {
  const flags = readPostMigrationFlags(database);
  let next = flags;
  if (!hasFlag(flags, POST_MIGRATION_FLAGS.normalizedSubjects) && hasNormalizedSubject(database)) {
    backfillNormalizedSubjects(database);
    next |= POST_MIGRATION_FLAGS.normalizedSubjects;
  }
  if (!hasFlag(flags, POST_MIGRATION_FLAGS.labelNameKeys) && hasNameKey(database)) {
    repairLabelNameKeys(database);
    next |= POST_MIGRATION_FLAGS.labelNameKeys;
  }
  if (snippetBuilder !== undefined && !hasFlag(flags, POST_MIGRATION_FLAGS.htmlSnippets)) {
    backfillHtmlSnippets(database, snippetBuilder);
    next |= POST_MIGRATION_FLAGS.htmlSnippets;
  }
  if (next !== flags) {
    writePostMigrationFlags(database, next);
  }
};
