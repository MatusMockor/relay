import { execFile } from 'node:child_process';
import { chmod, mkdir, readdir, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { T3Session } from '@relay/agent-launch';
import { describe, expect, it } from 'vitest';
import { loadBotToken } from '../src/config/bot-token';
import { ConfigurationError } from '../src/config/configuration-error';
import { openBridgeDatabase } from '../src/persistence';
import { FileT3SessionStore } from '../src/secrets/file-t3-session-store';
import { temporaryDirectory } from './support/temporary-directory';

const run = promisify(execFile);

const DATABASE = 'agent-bridge.sqlite';
const SESSION = 't3-session.json';
const SYSTEM_DIRECTORY = '/usr';
const SYSTEM_FILE = '/etc/hosts';
const isRoot = process.getuid?.() === 0;

const session: T3Session = {
  accessToken: 'test-access-token',
  expiresAt: '2027-01-28T10:00:00.000Z',
  environmentId: 'env-1',
  grantedMode: 'approval-required',
  resource: 'http://127.0.0.1:3773/mcp',
};

const refusal = async (work: Promise<unknown>): Promise<string> => {
  const error: unknown = await work.catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(ConfigurationError);
  return String(error);
};

const linked = async (dataDir: string, name: string): Promise<string> => {
  const target = join(dataDir, 'elsewhere');
  await writeFile(target, 'untouched', { mode: 0o600 });
  await symlink(target, join(dataDir, name));
  return join(dataDir, name);
};

describe('the data directory', () => {
  it.each([0o755, 0o750, 0o701])('is refused with mode %o', async (mode) => {
    const dataDir = await temporaryDirectory();
    await chmod(dataDir, mode);
    const store = new FileT3SessionStore(dataDir);

    expect(await refusal(openBridgeDatabase(dataDir))).toContain(`chmod 700 "${dataDir}"`);
    expect(await refusal(store.load())).toContain('chmod 700');
    expect(await refusal(store.save(session))).toContain('chmod 700');
  });

  it.skipIf(isRoot)('is refused when it belongs to someone else', async () => {
    expect(await refusal(openBridgeDatabase(SYSTEM_DIRECTORY))).toContain('nepatrí');
    expect(await refusal(new FileT3SessionStore(SYSTEM_DIRECTORY).load())).toContain('nepatrí');
  });

  it.each(['', '/'])('is refused when it is a symbolic link written with "%s"', async (ending) => {
    const parent = await temporaryDirectory();
    await mkdir(join(parent, 'target'), { mode: 0o700 });
    await symlink(join(parent, 'target'), join(parent, 'data'));
    const dataDir = `${join(parent, 'data')}${ending}`;
    const store = new FileT3SessionStore(dataDir);

    expect(await refusal(openBridgeDatabase(dataDir))).toContain('symbolický odkaz');
    expect(await refusal(store.load())).toContain('symbolický odkaz');
    expect(await refusal(store.save(session))).toContain('symbolický odkaz');
    expect(await readdir(join(parent, 'target'))).toEqual([]);
  });

  it('is refused when it is a symbolic link to nowhere', async () => {
    const parent = await temporaryDirectory();
    await symlink(join(parent, 'target'), join(parent, 'data'));

    expect(await refusal(openBridgeDatabase(join(parent, 'data')))).toContain('symbolický odkaz');
    expect(await readdir(parent)).toEqual(['data']);
  });

  it('may lie under a parent that is a symbolic link', async () => {
    const parent = await temporaryDirectory();
    await mkdir(join(parent, 'target'), { mode: 0o700 });
    await symlink(join(parent, 'target'), join(parent, 'linked'));
    const dataDir = join(parent, 'linked', 'data');

    (await openBridgeDatabase(dataDir)).close();
    const store = new FileT3SessionStore(dataDir);
    await store.save(session);

    expect(await store.load()).toEqual(session);
  });

  it('is refused when it is a file', async () => {
    const path = join(await temporaryDirectory(), 'file');
    await writeFile(path, '', { mode: 0o600 });
    expect(await refusal(openBridgeDatabase(path))).toContain('nie je priečinok');
  });
});

describe('private files', () => {
  it('are refused when they are symbolic links', async () => {
    const dataDir = await temporaryDirectory();
    await linked(dataDir, DATABASE);
    expect(await refusal(openBridgeDatabase(dataDir))).toContain('symbolický odkaz');

    const sessionDir = await temporaryDirectory();
    await linked(sessionDir, SESSION);
    const store = new FileT3SessionStore(sessionDir);
    expect(await refusal(store.load())).toContain('symbolický odkaz');
    expect(await refusal(store.save(session))).toContain('symbolický odkaz');

    const token = await linked(await temporaryDirectory(), 'token');
    expect(await refusal(loadBotToken({ DISCORD_BOT_TOKEN_FILE: token }))).toContain(
      'symbolický odkaz',
    );
  });

  it('are refused when a database side file is a symbolic link', async () => {
    const dataDir = await temporaryDirectory();
    await linked(dataDir, `${DATABASE}-wal`);
    expect(await refusal(openBridgeDatabase(dataDir))).toContain(`${DATABASE}-wal`);
  });

  it('are refused without waiting when they are a pipe or a directory', async () => {
    const dataDir = await temporaryDirectory();
    const pipe = join(dataDir, 'pipe');
    await run('mkfifo', ['-m', '600', pipe]);
    expect(await refusal(loadBotToken({ DISCORD_BOT_TOKEN_FILE: pipe }))).toContain(
      'nie je obyčajný súbor',
    );

    await rename(pipe, join(dataDir, DATABASE));
    expect(await refusal(openBridgeDatabase(dataDir))).toContain('nie je obyčajný súbor');

    await mkdir(join(dataDir, SESSION));
    expect(await refusal(new FileT3SessionStore(dataDir).load())).toContain(
      'nie je obyčajný súbor',
    );
  });

  it.skipIf(isRoot)('are refused when they belong to someone else', async () => {
    expect(await refusal(loadBotToken({ DISCORD_BOT_TOKEN_FILE: SYSTEM_FILE }))).toContain(
      'nepatrí',
    );
  });

  it('are refused when other users can read the database', async () => {
    const dataDir = await temporaryDirectory();
    await writeFile(join(dataDir, DATABASE), '');
    await chmod(join(dataDir, DATABASE), 0o644);
    expect(await refusal(openBridgeDatabase(dataDir))).toContain('chmod 600');
  });
});
