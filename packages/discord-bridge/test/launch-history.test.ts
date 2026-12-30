import { chmod, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { LaunchRecord } from '@relay/agent-launch';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  openBridgeDatabase,
  readLaunchHistory,
  SqliteLaunchDetailsRepository,
  SqliteLaunchRecordRepository,
} from '../src/persistence';
import { readBridgeDatabase } from '../src/persistence/bridge-database';
import { containerPreferences } from '../src/persistence/schema';
import { firstMigrations } from './support/first-migrations';
import { startedLaunch } from './support/launch-records';
import { LaunchWriterProcess } from './support/launch-writer-process';
import { choice } from './support/source-fixtures';
import { temporaryDirectory } from './support/temporary-directory';

const SINCE = new Date('2026-12-16T10:00:00.000Z');
const ALL = { since: SINCE, limit: 1_000 };
const BEFORE_DETAILS = 6;
const LONGEST_READ_MS = 400;

const failure: LaunchRecord['outcome'] = {
  status: 'failed',
  reason: 'machine-offline',
  detail: 'Stroj je offline',
};

const databaseWith = async (
  records: readonly LaunchRecord[],
  migrationsFolder?: string,
): Promise<string> => {
  const dataDir = await temporaryDirectory();
  const database = await openBridgeDatabase(dataDir, migrationsFolder);
  const repository = new SqliteLaunchRecordRepository(database.db);
  for (const record of records) {
    await repository.save(record);
  }
  database.close();
  return dataDir;
};

const keysIn = async (dataDir: string, query = ALL): Promise<string[]> =>
  (await readLaunchHistory(dataDir, query)).map(({ requestKey }) => requestKey);

describe('the history of launches', () => {
  it('lists recent launches from the newest with their description', async () => {
    const dataDir = await databaseWith([
      startedLaunch('too-old', { createdAt: '2026-12-16T09:59:59.999Z' }),
      startedLaunch('older', { createdAt: '2026-12-20T10:00:00.000Z', outcome: failure }),
      startedLaunch('follow-up', {
        createdAt: '2026-12-28T10:00:00.000Z',
        isFollowUpPending: true,
      }),
      startedLaunch('newest'),
    ]);
    const details = {
      requestKey: 'older',
      excerpt: 'Export padá',
      projectTitle: 'Projekt',
      modelLabel: 'Agent - model',
    };
    const database = await openBridgeDatabase(dataDir);
    await new SqliteLaunchDetailsRepository(database.db).save({ ...details, excerpt: null });
    await new SqliteLaunchDetailsRepository(database.db).save(details);
    database.close();

    const history = await readLaunchHistory(dataDir, ALL);

    expect(history.map(({ requestKey }) => requestKey)).toEqual(['newest', 'follow-up', 'older']);
    expect(history[2]).toMatchObject({ choice, outcome: failure, details });
    expect(history[0]?.details).toBeNull();
    expect(await keysIn(dataDir, { ...ALL, limit: 1 })).toEqual(['newest']);
  });

  it('is empty without a database and creates none', async () => {
    const root = await temporaryDirectory();
    const empty = join(root, 'empty');
    await mkdir(empty, { mode: 0o700 });

    expect(await keysIn(join(root, 'missing'))).toEqual([]);
    expect(await keysIn(empty)).toEqual([]);
    expect(await readdir(root)).toEqual(['empty']);
    expect(await readdir(empty)).toEqual([]);
  });

  it('is empty for a database older than the launches', async () => {
    const dataDir = await temporaryDirectory();
    await writeFile(join(dataDir, 'agent-bridge.sqlite'), '', { mode: 0o600 });

    expect(await keysIn(dataDir)).toEqual([]);
  });

  it('reads a database made before the descriptions and does not change its form', async () => {
    const dataDir = await databaseWith(
      [startedLaunch('earlier')],
      await firstMigrations(BEFORE_DETAILS),
    );

    expect(await readLaunchHistory(dataDir, ALL)).toMatchObject([
      { requestKey: 'earlier', details: null },
    ]);
    const reopened = await openBridgeDatabase(dataDir);
    onTestFinished(() => {
      reopened.close();
    });
    await new SqliteLaunchDetailsRepository(reopened.db).save({
      requestKey: 'earlier',
      excerpt: null,
      projectTitle: 'Projekt',
      modelLabel: 'Agent',
    });
    expect((await readLaunchHistory(dataDir, ALL))[0]?.details).toMatchObject({
      projectTitle: 'Projekt',
    });
  });

  it('cannot write and leaves every file private', async () => {
    const dataDir = await databaseWith([startedLaunch('one')]);

    await expect(
      readBridgeDatabase(dataDir, (db) => db.delete(containerPreferences).run()),
    ).rejects.toThrow(/readonly/);
    const modes = await Promise.all(
      (await readdir(dataDir)).map(async (name) => (await stat(join(dataDir, name))).mode & 0o777),
    );
    expect(new Set(modes)).toEqual(new Set([0o600]));
  });

  it('refuses a database other users can read', async () => {
    const dataDir = await databaseWith([startedLaunch('one')]);
    await chmod(join(dataDir, 'agent-bridge.sqlite'), 0o644);

    await expect(readLaunchHistory(dataDir, ALL)).rejects.toThrow('iní používatelia');
  });
});

describe('the history while the service runs in another process', () => {
  it('sees new launches and never stops the service from writing', async () => {
    const dataDir = await temporaryDirectory();
    const service = await LaunchWriterProcess.start(dataDir);
    expect(await keysIn(dataDir)).toEqual([]);

    const written = service.ask('write 300').then(() => true);
    const counts: number[] = [];
    while (!(await Promise.race([written, delay(1, false)]))) {
      counts.push((await keysIn(dataDir)).length);
    }

    expect(counts.length).toBeGreaterThan(1);
    expect(counts).toEqual(counts.toSorted((left, right) => left - right));
    expect(await keysIn(dataDir)).toHaveLength(300);
    await service.ask('write 1');
    expect(await keysIn(dataDir)).toHaveLength(301);
    expect(await service.stop()).toEqual([0, null]);
    expect(await keysIn(dataDir)).toHaveLength(301);
  });

  it('answers at once while the service holds the lock for writing', async () => {
    const dataDir = await temporaryDirectory();
    const service = await LaunchWriterProcess.start(dataDir);
    await service.ask('write 1');
    await service.ask('lock');
    const startedAt = performance.now();

    expect(await keysIn(dataDir)).toEqual(['key-1']);
    expect(performance.now() - startedAt).toBeLessThan(LONGEST_READ_MS);
  });
});
