import { mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  copyBridgeDatabase,
  openBridgeDatabase,
  SqliteDefaultModelRepository,
} from '../src/persistence';
import { isInside } from '../src/secrets/file-access';
import { temporaryDirectory } from './support/temporary-directory';

const MODEL = { instanceId: 'agent-1', driverKind: 'codex', model: 'from-terminal' };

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
    await (await open(from)).save(MODEL);
    const before = await contents(from);

    await copyBridgeDatabase({ from, to });

    expect(await contents(from)).toEqual(before);
    expect(await readdir(to)).toEqual(['agent-bridge.sqlite']);
    expect(await (await open(to)).find()).toEqual(MODEL);
  });

  it('refuses a database behind a link', async () => {
    const from = await temporaryDirectory();
    const linked = await temporaryDirectory();
    const to = await temporaryDirectory();
    await (await open(from)).save(MODEL);
    await symlink(join(from, 'agent-bridge.sqlite'), join(linked, 'agent-bridge.sqlite'));

    await expect(copyBridgeDatabase({ from: linked, to })).rejects.toThrow('symbolický odkaz');
    expect(await readdir(to)).toEqual([]);
  });

  it('copies nothing from an empty folder and explains a broken file', async () => {
    const from = await temporaryDirectory();
    const to = await temporaryDirectory();
    await copyBridgeDatabase({ from, to });
    expect(await readdir(to)).toEqual([]);

    await writeFile(join(from, 'agent-bridge.sqlite'), 'not a database', { mode: 0o600 });
    await expect(copyBridgeDatabase({ from, to })).rejects.toThrow('sa nepodarilo prečítať');
    expect(await readFile(join(from, 'agent-bridge.sqlite'), 'utf8')).toBe('not a database');
  });
});

describe('recognising a folder inside another one', () => {
  it('follows links and accepts only the folder and what it holds', async () => {
    const outer = await temporaryDirectory();
    const other = await temporaryDirectory();
    const inner = join(outer, 'inner');
    await mkdir(inner);
    const alias = join(other, 'alias');
    await symlink(inner, alias);

    expect(await isInside(outer, outer)).toBe(true);
    expect(await isInside(outer, alias)).toBe(true);
    expect(await isInside(outer, other)).toBe(false);
    expect(await isInside(outer, `${outer}-sibling`)).toBe(false);
  });
});
