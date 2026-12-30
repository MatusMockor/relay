import { describe, expect, it } from 'vitest';
import { SqliteIdentifyWindowRepository, openBridgeDatabase } from '../src/persistence';
import { temporaryDirectory } from './support/temporary-directory';

describe('SqliteIdentifyWindowRepository', () => {
  it('keeps one window per application after the database is opened again', async () => {
    const dataDir = await temporaryDirectory();
    const first = await openBridgeDatabase(dataDir);
    const { signal } = new AbortController();
    const windows = new SqliteIdentifyWindowRepository(first.db);
    expect(await windows.find('app-1')).toBeNull();
    await windows.save('app-1', { startedAtMs: 1, used: 1 }, signal);
    await windows.save('app-1', { startedAtMs: 1_798_545_600_000, used: 2 }, signal);
    await windows.save('app-2', { startedAtMs: 3, used: 3 }, signal);
    first.close();

    const second = await openBridgeDatabase(dataDir);
    const reopened = new SqliteIdentifyWindowRepository(second.db);
    expect(await reopened.find('app-1')).toEqual({ startedAtMs: 1_798_545_600_000, used: 2 });
    expect(await reopened.find('app-2')).toEqual({ startedAtMs: 3, used: 3 });
    second.close();
  });
});
