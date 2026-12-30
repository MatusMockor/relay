import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type BridgeDatabase,
  SqliteIdentifyWindowRepository,
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  SqliteMessageArchiveRepository,
  openBridgeDatabase,
} from '../src/persistence';
import { choice, container, sourceMessage } from './support/source-fixtures';
import { temporaryDirectory } from './support/temporary-directory';

const LONGEST_BLOCK_MS = 400;
const LOCK_HELD_MS = 700;
const ARCHIVED_AT = '2026-12-29T10:00:00.000Z';

const lockedDatabase = async (): Promise<{ database: BridgeDatabase; release: () => void }> => {
  const dataDir = await temporaryDirectory();
  const database = await openBridgeDatabase(dataDir);
  const other = new Database(join(dataDir, 'agent-bridge.sqlite'));
  onTestFinished(() => {
    other.close();
    database.close();
  });
  other.exec('BEGIN IMMEDIATE');
  return { database, release: () => other.exec('ROLLBACK') };
};

const longestBlockDuring = async (work: Promise<unknown>): Promise<number> => {
  const histogram = monitorEventLoopDelay({ resolution: 5 });
  histogram.enable();
  await work;
  histogram.disable();
  return histogram.max / 1_000_000;
};

describe('a database locked by another process', () => {
  it('delays every write without blocking the event loop', async () => {
    const { database, release } = await lockedDatabase();
    const records = new SqliteLaunchRecordRepository(database.db);
    const preferences = new SqliteLaunchPreferenceRepository(database.db);
    const archive = new SqliteMessageArchiveRepository(database.db);
    const record = {
      requestKey: 'key-1',
      sourceFingerprint: 'source-1',
      container,
      choice,
      remember: false,
      outcome: { status: 'failed', reason: 'uncertain', detail: '' },
      isFollowUpPending: true,
      createdAt: ARCHIVED_AT,
    } as const;

    const writes = Promise.all([
      records.save(record),
      preferences.saveLastUsed(choice, ARCHIVED_AT),
      preferences.remember('discord', 'channel-1', choice, ARCHIVED_AT),
      archive.save(container, [sourceMessage()], ARCHIVED_AT),
      delay(LOCK_HELD_MS).then(release),
    ]);

    expect(await longestBlockDuring(writes)).toBeLessThan(LONGEST_BLOCK_MS);
    expect(await records.find('key-1')).toEqual(record);
    expect(await preferences.lastUsed()).toEqual(choice);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
    expect(await archive.search('export', 5)).toHaveLength(1);
  });

  it('does not write a cancelled count of new sessions after the lock is released', async () => {
    const { database, release } = await lockedDatabase();
    const windows = new SqliteIdentifyWindowRepository(database.db);
    const cancelled = new AbortController();
    const saving = windows.save('app-1', { startedAtMs: 1, used: 1 }, cancelled.signal);

    cancelled.abort();
    release();

    await expect(saving).rejects.toMatchObject({ name: 'AbortError' });
    expect(await windows.find('app-1')).toBeNull();
  });

  it('still answers reads at once', async () => {
    const { database } = await lockedDatabase();
    const startedAt = performance.now();
    expect(await new SqliteLaunchPreferenceRepository(database.db).lastUsed()).toBeNull();
    expect(performance.now() - startedAt).toBeLessThan(LONGEST_BLOCK_MS);
  });

  it('gives up after a bounded time', async () => {
    const { database } = await lockedDatabase();
    const startedAt = performance.now();
    await expect(
      new SqliteLaunchPreferenceRepository(database.db).saveLastUsed(choice, ARCHIVED_AT),
    ).rejects.toMatchObject({ code: 'SQLITE_BUSY' });
    expect(performance.now() - startedAt).toBeLessThan(5_000);
  });
});
