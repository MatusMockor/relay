import { readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

const JournalEntrySchema = z.looseObject({ idx: z.number().int(), tag: z.string().min(1) });
const JournalSchema = z.looseObject({ entries: z.array(JournalEntrySchema) });

type JournalEntry = z.infer<typeof JournalEntrySchema>;

const DRIZZLE_FOLDER = new URL('../drizzle/', import.meta.url);
const OUTPUT = new URL('../src/migrations/bundled-migrations.ts', import.meta.url);

const readText = (path: string): string => readFileSync(new URL(path, DRIZZLE_FOLDER), 'utf8');

const migrationKey = (entry: JournalEntry): string => `m${String(entry.idx).padStart(4, '0')}`;

const journal = JournalSchema.parse(JSON.parse(readText('meta/_journal.json')));
const migrations = Object.fromEntries(
  journal.entries.map((entry) => [migrationKey(entry), readText(`${entry.tag}.sql`)]),
);

const source = [
  "import type { BundledMigrations } from '../database/bundled-migrations-format';",
  '',
  `export const bundledMigrations: BundledMigrations = ${JSON.stringify({ journal, migrations })};`,
  '',
].join('\n');

writeFileSync(OUTPUT, source);
