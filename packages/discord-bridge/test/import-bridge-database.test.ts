import { readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  importBridgeDatabase,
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

const withModels = async <Value>(
  folder: string,
  work: (models: SqliteDefaultModelRepository) => Promise<Value>,
): Promise<Value> => {
  const database = await openBridgeDatabase(folder);
  try {
    return await work(new SqliteDefaultModelRepository(database.db));
  } finally {
    database.close();
  }
};

const saveClosed = (folder: string, name: string) =>
  withModels(folder, (models) => models.save(model(name)));

const findClosed = (folder: string) => withModels(folder, (models) => models.find());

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

    await importBridgeDatabase({ from, to });

    expect(await contents(from)).toEqual(before);
    expect(await readdir(to)).toEqual(['agent-bridge.sqlite']);
    expect(await (await open(to)).find()).toEqual(model('from-terminal'));
  });

  it('sets existing data aside and brings them back after an undo', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await (await open(from)).save(model('from-terminal'));
    await saveClosed(to, 'from-relay');

    const imported = await importBridgeDatabase({ from, to });

    expect(await findClosed(to)).toEqual(model('from-terminal'));
    expect((await readdir(to)).filter((name) => name.startsWith('before-import-'))).toHaveLength(1);
    await imported.undo();
    expect(await findClosed(to)).toEqual(model('from-relay'));
    expect(await readdir(to)).toEqual(['agent-bridge.sqlite']);
  });

  it('leaves nothing behind after an undo without earlier data', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await saveClosed(from, 'from-terminal');

    await (await importBridgeDatabase({ from, to })).undo();

    expect(await readdir(to)).toEqual([]);
  });

  it('refuses the folder of Relay itself and a database behind a link', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await saveClosed(from, 'from-terminal');
    const alias = join(to, 'alias');
    await symlink(from, alias);
    const linked = await temporaryDirectory();
    await symlink(join(from, 'agent-bridge.sqlite'), join(linked, 'agent-bridge.sqlite'));

    await expect(importBridgeDatabase({ from: alias, to: from })).rejects.toThrow(
      'kde ich má Relay',
    );
    await expect(importBridgeDatabase({ from: linked, to })).rejects.toThrow('symbolický odkaz');
    expect(await findClosed(from)).toEqual(model('from-terminal'));
  });

  it('copies nothing from an empty folder and explains a broken file', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await importBridgeDatabase({ from, to });
    expect(await readdir(to)).toEqual([]);

    await writeFile(join(from, 'agent-bridge.sqlite'), 'not a database', { mode: 0o600 });
    await expect(importBridgeDatabase({ from, to })).rejects.toThrow('sa nepodarilo prečítať');
    expect(await readdir(to)).toEqual([]);
  });
});
