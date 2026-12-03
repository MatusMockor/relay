import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { migrate, openDatabase, SQLITE_MIGRATIONS_FOLDER, type SqliteDatabase } from '../../src';
import { bundledMigrations, migrateBundled } from '../../src/expo';
import { createExpoTestStore, plainSnippet } from '../support/expo-test-database';

const JournalSchema = z.looseObject({
  entries: z.array(z.looseObject({ idx: z.number(), tag: z.string() })),
});

type JournalEntry = z.infer<typeof JournalSchema>['entries'][number];

interface SchemaRow {
  readonly type: string;
  readonly name: string;
  readonly tableName: string;
  readonly sql: string | null;
}

const readJournal = (): z.infer<typeof JournalSchema> =>
  JournalSchema.parse(
    JSON.parse(readFileSync(join(SQLITE_MIGRATIONS_FOLDER, 'meta', '_journal.json'), 'utf8')),
  );

const folderMigrations = (entries: readonly JournalEntry[]): Record<string, string> =>
  Object.fromEntries(
    entries.map((entry) => [
      `m${String(entry.idx).padStart(4, '0')}`,
      readFileSync(join(SQLITE_MIGRATIONS_FOLDER, `${entry.tag}.sql`), 'utf8'),
    ]),
  );

const schemaOf = (database: SqliteDatabase): SchemaRow[] =>
  database.db.all<SchemaRow>(
    sql`select type, name, tbl_name as tableName, sql from sqlite_master order by type, name`,
  );

const appliedCount = (database: SqliteDatabase): number =>
  database.db.all(sql`select id from __drizzle_migrations`).length;

describe('bundled migrations', () => {
  it('matches the migrations folder', () => {
    const journal = readJournal();

    expect(bundledMigrations.journal).toEqual(journal);
    expect(bundledMigrations.migrations).toEqual(folderMigrations(journal.entries));
  });

  it('migrates to the same schema as the migrations folder', () => {
    const folder = openDatabase(':memory:');
    migrate(folder);
    const bundled = createExpoTestStore();

    const expected = schemaOf(folder);
    expect(expected.length).toBeGreaterThan(50);
    expect(schemaOf(bundled.database)).toEqual(expected);
    folder.close();
    bundled.database.close();
  });

  it('applies nothing again on a database that is already migrated', () => {
    const { database } = createExpoTestStore();
    const before = schemaOf(database);

    migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });

    expect(schemaOf(database)).toEqual(before);
    expect(appliedCount(database)).toBe(readJournal().entries.length);
    database.close();
  });
});
