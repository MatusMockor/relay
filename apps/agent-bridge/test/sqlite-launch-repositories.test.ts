import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { LaunchChoice, LaunchRecord } from '@relay/agent-launch';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  type BridgeDatabase,
  SqliteDefaultModelRepository,
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  openBridgeDatabase,
} from '../src/persistence';
import { choice, container } from './support/source-fixtures';
import { temporaryDirectory } from './support/temporary-directory';

const open = async (dataDir: string): Promise<BridgeDatabase> => {
  const database = await openBridgeDatabase(dataDir);
  onTestFinished(() => {
    database.close();
  });
  return database;
};

const EARLIER = '2026-12-29T10:00:00.000Z';
const LATER = '2026-12-29T10:01:00.000Z';

const failed: LaunchRecord = {
  requestKey: 'key-1',
  sourceFingerprint: 'source-1',
  container,
  choice,
  remember: true,
  outcome: { status: 'failed', reason: 'uncertain', detail: 'Odpoveď sa stratila' },
  isFollowUpPending: false,
  createdAt: '2026-12-29T10:00:00.000Z',
};

const started: LaunchRecord = {
  ...failed,
  outcome: {
    status: 'started',
    environmentId: 'env-1',
    threadId: 'thread-1',
    url: 'https://t3.example.test/threads/env-1/thread-1',
  },
  isFollowUpPending: true,
  createdAt: '2026-12-29T10:01:00.000Z',
};

describe('openBridgeDatabase', () => {
  it('creates a data directory only the owner can open', async () => {
    const dataDir = join(await temporaryDirectory(), 'nested', 'data');
    await open(dataDir);
    expect((await stat(dataDir)).mode & 0o777).toBe(0o700);
  });

  it('keeps every database file private', async () => {
    const dataDir = await temporaryDirectory();
    await new SqliteLaunchRecordRepository((await open(dataDir)).db).save(started);

    const files = await readdir(dataDir);
    const modes = await Promise.all(files.map((file) => stat(join(dataDir, file))));
    expect(files).toContain('agent-bridge.sqlite-wal');
    expect(new Set(modes.map(({ mode }) => mode & 0o777))).toEqual(new Set([0o600]));
  });

  it('opens an existing directory again without losing data', async () => {
    const dataDir = await temporaryDirectory();
    const first = await openBridgeDatabase(dataDir);
    await new SqliteLaunchRecordRepository(first.db).save(started);
    await new SqliteLaunchPreferenceRepository(first.db).saveLastUsed(choice, EARLIER);
    first.close();

    const second = await open(dataDir);
    expect(await new SqliteLaunchRecordRepository(second.db).find('key-1')).toEqual(started);
    expect(await new SqliteLaunchPreferenceRepository(second.db).lastUsed()).toEqual(choice);
  });
});

describe('SqliteLaunchRecordRepository', () => {
  it('returns null for an unknown key and the latest record for a saved one', async () => {
    const records = new SqliteLaunchRecordRepository((await open(await temporaryDirectory())).db);
    expect(await records.find('key-1')).toBeNull();

    await records.save(failed);
    expect(await records.find('key-1')).toEqual(failed);

    await records.save(started);
    expect(await records.find('key-1')).toEqual(started);
    expect(await records.find('key-2')).toBeNull();
  });

  it('lists every record of a source, also after a restart', async () => {
    const dataDir = await temporaryDirectory();
    const first = await openBridgeDatabase(dataDir);
    const records = new SqliteLaunchRecordRepository(first.db);
    await records.save(failed);
    await records.save({ ...started, requestKey: 'key-2' });
    await records.save({ ...started, requestKey: 'key-3', sourceFingerprint: 'source-2' });
    first.close();

    const reopened = new SqliteLaunchRecordRepository((await open(dataDir)).db);
    const found = await reopened.findBySource('source-1');

    expect(found).toHaveLength(2);
    expect(found).toEqual(expect.arrayContaining([failed, { ...started, requestKey: 'key-2' }]));
    expect(await reopened.findBySource('source-3')).toEqual([]);
  });
});

describe('SqliteLaunchPreferenceRepository', () => {
  it('remembers the latest choice per source kind and container', async () => {
    const preferences = new SqliteLaunchPreferenceRepository(
      (await open(await temporaryDirectory())).db,
    );
    const fix: LaunchChoice = { ...choice, action: 'fix' };
    await preferences.remember('discord', 'channel-1', choice, EARLIER);
    await preferences.remember('discord', 'channel-1', fix, EARLIER);

    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(fix);
    expect(await preferences.forContainer('slack', 'channel-1')).toBeNull();
    expect(await preferences.forContainer('discord', 'channel-2')).toBeNull();
  });

  it('keeps the last used choice independent from remembered ones', async () => {
    const preferences = new SqliteLaunchPreferenceRepository(
      (await open(await temporaryDirectory())).db,
    );
    await preferences.remember('discord', 'channel-1', choice, EARLIER);
    expect(await preferences.lastUsed()).toBeNull();

    const other: LaunchChoice = { ...choice, projectId: 'project-2' };
    await preferences.saveLastUsed(choice, EARLIER);
    await preferences.saveLastUsed(other, EARLIER);

    expect(await preferences.lastUsed()).toEqual(other);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
  });

  it('does not replace a newer choice with an older one, also after a restart', async () => {
    const dataDir = await temporaryDirectory();
    const fix: LaunchChoice = { ...choice, action: 'fix' };
    const first = await openBridgeDatabase(dataDir);
    const written = new SqliteLaunchPreferenceRepository(first.db);
    await written.remember('discord', 'channel-1', choice, LATER);
    await written.saveLastUsed(choice, LATER);
    first.close();

    const preferences = new SqliteLaunchPreferenceRepository((await open(dataDir)).db);
    await preferences.remember('discord', 'channel-1', fix, EARLIER);
    await preferences.saveLastUsed(fix, EARLIER);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
    expect(await preferences.lastUsed()).toEqual(choice);

    await preferences.remember('discord', 'channel-1', fix, LATER);
    await preferences.saveLastUsed(fix, LATER);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(fix);
    expect(await preferences.lastUsed()).toEqual(fix);
  });
});

describe('SqliteDefaultModelRepository', () => {
  it('keeps one default model after a restart', async () => {
    const dataDir = await temporaryDirectory();
    const first = new SqliteDefaultModelRepository((await open(dataDir)).db);
    expect(await first.find()).toBeNull();
    const model = { instanceId: 'agent-1', driverKind: 'agent', model: 'model-1' };
    await first.save(model);
    await first.save({ ...model, driverKind: null, model: 'model-2' });

    const second = new SqliteDefaultModelRepository((await open(dataDir)).db);

    expect(await second.find()).toEqual({ ...model, driverKind: null, model: 'model-2' });
  });
});
