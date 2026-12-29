import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  openBridgeDatabase,
} from '../src/persistence';
import { choice, container } from './support/source-fixtures';
import { temporaryDirectory } from './support/temporary-directory';

const MIGRATIONS = fileURLToPath(new URL('../drizzle', import.meta.url));
const BEFORE_FOLLOW_UPS = 3;
const CREATED_AT = '2026-12-29T10:00:00.000Z';
const outcome = {
  status: 'started',
  environmentId: 'env-1',
  threadId: 'thread-1',
  url: 'https://t3.example.test/threads/env-1/thread-1',
};

const olderRecords = sqliteTable('launch_records', {
  requestKey: text('request_key').primaryKey(),
  sourceFingerprint: text('source_fingerprint').notNull(),
  container: text('container', { mode: 'json' }).notNull(),
  choice: text('choice', { mode: 'json' }).notNull(),
  remember: integer('remember', { mode: 'boolean' }).notNull(),
  outcome: text('outcome', { mode: 'json' }).notNull(),
  createdAt: text('created_at').notNull(),
});

const olderPreferences = sqliteTable('container_preferences', {
  kind: text('kind').notNull(),
  containerId: text('container_id').notNull(),
  choice: text('choice', { mode: 'json' }).notNull(),
});

const olderLastUsed = sqliteTable('last_used_choice', {
  id: integer('id').primaryKey(),
  choice: text('choice', { mode: 'json' }).notNull(),
});

const olderMigrations = async (): Promise<string> => {
  const folder = await temporaryDirectory();
  await cp(MIGRATIONS, folder, { recursive: true });
  const path = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(await readFile(path, 'utf8')) as { entries: unknown[] };
  const entries = journal.entries.slice(0, BEFORE_FOLLOW_UPS);
  await writeFile(path, JSON.stringify({ ...journal, entries }));
  return folder;
};

const olderDatabase = async (): Promise<string> => {
  const dataDir = await temporaryDirectory();
  const path = join(dataDir, 'agent-bridge.sqlite');
  await writeFile(path, '', { mode: 0o600 });
  const sqlite = new Database(path);
  const db = drizzle({ client: sqlite });
  migrate(db, { migrationsFolder: await olderMigrations() });
  db.insert(olderRecords)
    .values({
      requestKey: 'key-1',
      sourceFingerprint: 'source-1',
      container,
      choice,
      remember: true,
      outcome,
      createdAt: CREATED_AT,
    })
    .run();
  db.insert(olderPreferences).values({ kind: 'discord', containerId: 'channel-1', choice }).run();
  db.insert(olderLastUsed).values({ id: 1, choice }).run();
  sqlite.close();
  return dataDir;
};

describe('the migration that adds the work after a launch', () => {
  it('keeps older rows, treats their work as done and accepts any newer choice', async () => {
    const database = await openBridgeDatabase(await olderDatabase());
    onTestFinished(() => {
      database.close();
    });
    const records = new SqliteLaunchRecordRepository(database.db);
    const preferences = new SqliteLaunchPreferenceRepository(database.db);

    expect(await records.find('key-1')).toEqual({
      requestKey: 'key-1',
      sourceFingerprint: 'source-1',
      container,
      choice,
      remember: true,
      outcome,
      isFollowUpPending: false,
      createdAt: CREATED_AT,
    });
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
    expect(await preferences.lastUsed()).toEqual(choice);

    const newer = { ...choice, action: 'fix' } as const;
    await preferences.remember('discord', 'channel-1', newer, CREATED_AT);
    await preferences.saveLastUsed(newer, CREATED_AT);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(newer);
    expect(await preferences.lastUsed()).toEqual(newer);
  });
});
