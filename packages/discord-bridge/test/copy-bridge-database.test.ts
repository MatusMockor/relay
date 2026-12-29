import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  copyBridgeDatabase,
  openBridgeDatabase,
  SqliteDefaultModelRepository,
} from '../src/persistence';
import { temporaryDirectory } from './support/temporary-directory';

const model = (name: string) => ({ instanceId: 'agent-1', driverKind: 'codex', model: name });

const open = async (folder: string) => {
  const database = await openBridgeDatabase(folder);
  onTestFinished(() => {
    database.close();
  });
  return new SqliteDefaultModelRepository(database.db);
};

const contents = async (folder: string): Promise<Record<string, string>> =>
  Object.fromEntries(
    await Promise.all(
      (await readdir(folder)).map(
        async (name) => [name, await readFile(join(folder, name), 'base64')] as const,
      ),
    ),
  );

describe('copying the data of the service', () => {
  it('takes changes that are still in the journal and leaves the source alone', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await (await open(from)).save(model('from-terminal'));
    const before = await contents(from);

    await copyBridgeDatabase({ from, to });

    expect(await contents(from)).toEqual(before);
    expect(await readdir(to)).toEqual(['agent-bridge.sqlite']);
    expect(await (await open(to)).find()).toEqual(model('from-terminal'));
  });

  it('keeps data that Relay already has', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await (await open(from)).save(model('from-terminal'));
    await (await open(to)).save(model('from-relay'));

    await copyBridgeDatabase({ from, to });

    expect(await (await open(to)).find()).toEqual(model('from-relay'));
  });

  it('copies nothing from an empty folder and explains a broken file', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await copyBridgeDatabase({ from, to });
    expect(await readdir(to)).toEqual([]);

    await writeFile(join(from, 'agent-bridge.sqlite'), 'not a database');
    await expect(copyBridgeDatabase({ from, to })).rejects.toThrow('sa nepodarilo prevziať');
    expect(await readdir(to)).toEqual([]);
  });
});
