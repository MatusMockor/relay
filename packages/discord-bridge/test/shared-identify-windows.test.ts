import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  createIdentifyWindows,
  FileIdentifyWindowRepository,
  openBridgeDatabase,
  SqliteIdentifyWindowRepository,
} from '../src/persistence';
import { temporaryDirectory } from './support/temporary-directory';

const active = (): AbortSignal => new AbortController().signal;

const openDatabase = async () => {
  const database = await openBridgeDatabase(await temporaryDirectory());
  onTestFinished(() => {
    database.close();
  });
  return database.db;
};

describe('the count of Discord sessions shared by both ways of running', () => {
  it('is seen by another service with its own database', async () => {
    const shared = await temporaryDirectory();
    const terminal = createIdentifyWindows(shared, await openDatabase());
    const relay = createIdentifyWindows(shared, await openDatabase());

    await terminal.save('app-1', { startedAtMs: 10, used: 4 }, active());
    await relay.save('app-2', { startedAtMs: 20, used: 1 }, active());

    expect(await relay.find('app-1')).toEqual({ startedAtMs: 10, used: 4 });
    expect(await terminal.find('app-2')).toEqual({ startedAtMs: 20, used: 1 });
  });

  it('keeps an older count that is only in the database', async () => {
    const db = await openDatabase();
    await new SqliteIdentifyWindowRepository(db).save(
      'app-1',
      { startedAtMs: 10, used: 7 },
      active(),
    );
    const windows = createIdentifyWindows(await temporaryDirectory(), db);

    expect(await windows.find('app-1')).toEqual({ startedAtMs: 10, used: 7 });
  });

  it.each([
    [{ startedAtMs: 30, used: 1 }, { startedAtMs: 10, used: 9 }, 30, 1],
    [{ startedAtMs: 10, used: 9 }, { startedAtMs: 30, used: 1 }, 30, 1],
    [{ startedAtMs: 10, used: 2 }, { startedAtMs: 10, used: 9 }, 10, 9],
  ])('prefers the newer or the larger of %j and %j', async (file, own, startedAtMs, used) => {
    const directory = await temporaryDirectory();
    const db = await openDatabase();
    await new FileIdentifyWindowRepository(directory).save('app-1', file, active());
    await new SqliteIdentifyWindowRepository(db).save('app-1', own, active());

    expect(await createIdentifyWindows(directory, db).find('app-1')).toEqual({ startedAtMs, used });
  });

  it('writes nothing after a cancelled save and refuses a damaged file', async () => {
    const directory = await temporaryDirectory();
    const windows = new FileIdentifyWindowRepository(directory);
    const save = windows.save('app-1', { startedAtMs: 1, used: 1 }, AbortSignal.abort());
    await expect(save).rejects.toMatchObject({ name: 'AbortError' });
    expect(await windows.find('app-1')).toBeNull();

    const path = join(directory, 'discord-connections.json');
    await writeFile(path, '{"app-1":{"used":-1}}', { mode: 0o600 });
    await expect(windows.find('app-1')).rejects.toThrow('je poškodený');
    expect(await readFile(path, 'utf8')).toContain('-1');
  });
});
