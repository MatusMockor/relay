import { createHash } from 'node:crypto';
import { chmod, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { qaPaths } from '../config/qa-paths';

const MIGRATIONS = join(qaPaths.repoRoot, 'packages', 'discord-bridge', 'drizzle');
const BEFORE_DETAILS = 6;
const DAY_MS = 24 * 3_600_000;

const JournalSchema = z.object({
  entries: z.array(z.object({ idx: z.number(), when: z.number(), tag: z.string() })),
});

export const TERMINAL_CHECKS = {
  started: { channel: 'chyby', url: 'https://t3.example.test/threads/env-1/thread-started' },
  failed: { channel: 'platby' },
  old: { channel: 'archiv-kontrol' },
} as const;

const RECORDS = [
  {
    key: 'started',
    channel: TERMINAL_CHECKS.started.channel,
    daysAgo: 1,
    outcome: {
      status: 'started',
      environmentId: 'env-1',
      threadId: 'thread-started',
      url: TERMINAL_CHECKS.started.url,
    },
  },
  {
    key: 'failed',
    channel: TERMINAL_CHECKS.failed.channel,
    daysAgo: 2,
    outcome: { status: 'failed', reason: 'machine-offline', detail: '' },
  },
  {
    key: 'old',
    channel: TERMINAL_CHECKS.old.channel,
    daysAgo: 20,
    outcome: { status: 'failed', reason: 'machine-offline', detail: '' },
  },
] as const;

const CHOICE = {
  environmentId: 'env-1',
  projectId: 'project-1',
  folderPath: null,
  instanceId: 'agent-1',
  model: 'model-1',
  action: 'check',
};

const migrate = async (database: DatabaseSync): Promise<void> => {
  const journal = JournalSchema.parse(
    JSON.parse(await readFile(join(MIGRATIONS, 'meta', '_journal.json'), 'utf8')),
  );
  database.exec(
    'CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)',
  );
  const remember = database.prepare(
    'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
  );
  for (const { tag, when } of journal.entries.filter(({ idx }) => idx < BEFORE_DETAILS)) {
    const sql = await readFile(join(MIGRATIONS, `${tag}.sql`), 'utf8');
    database.exec(sql);
    remember.run(createHash('sha256').update(sql).digest('hex'), when);
  }
};

const record = (database: DatabaseSync): void => {
  const insert = database.prepare(
    'INSERT INTO launch_records (request_key, container, choice, outcome, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  RECORDS.forEach(({ key, channel, daysAgo, outcome }) => {
    const container = {
      kind: 'discord',
      workspaceId: '123456789012345678',
      containerId: `channel-${key}`,
      name: channel,
      url: 'https://discord.com/channels/123456789012345678/1',
    };
    insert.run(
      key,
      JSON.stringify(container),
      JSON.stringify(CHOICE),
      JSON.stringify(outcome),
      new Date(Date.now() - daysAgo * DAY_MS).toISOString(),
    );
  });
};

export const writeTerminalHistory = async (dataDir: string): Promise<void> => {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  const file = join(dataDir, 'agent-bridge.sqlite');
  const database = new DatabaseSync(file);
  try {
    await migrate(database);
    record(database);
  } finally {
    database.close();
  }
  await chmod(file, 0o600);
};
