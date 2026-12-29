import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FakeT3Server } from '@relay/agent-launch/testing';
import {
  acquireInstanceLock,
  openBridgeDatabase,
  SqliteDefaultModelRepository,
  TerminalSetup,
} from '@relay/discord-bridge';
import {
  APPLICATION_ID,
  type FakeDiscord,
  OWNER_ID,
  STRANGER_ID,
} from '@relay/discord-bridge/testing';
import { NamespacedSecretStore } from '@relay/local-runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscordSettingsStore } from '../../src/main/discord-launch/setup/discord-settings-store';
import { TerminalTakeover } from '../../src/main/discord-launch/setup/terminal-takeover';
import { T3ConnectionStore } from '../../src/main/launcher/t3/t3-connection-store';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { AesTestCipher } from './support/aes-test-cipher';
import { DiscordLaunchHarness } from './support/discord-launch-harness';
import { DISCORD_MIGRATIONS, DISCORD_TOKEN, startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';

const MODEL = { instanceId: 'agent-1', driverKind: 'codex', model: 'model-1' };

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;
let configDir: string;
let dataDir: string;

const originals = async (): Promise<Record<string, string>> => {
  const files = [
    join(configDir, 'env'),
    join(configDir, 'discord-token'),
    ...(await readdir(dataDir))
      .filter((name) => name.startsWith('agent-bridge.sqlite'))
      .map((name) => join(dataDir, name)),
  ];
  return Object.fromEntries(
    await Promise.all(files.map(async (path) => [path, await readFile(path, 'base64')] as const)),
  );
};

const createTerminalSetup = async (): Promise<void> => {
  configDir = dir.file('home/.config/agent-bridge');
  dataDir = dir.file('home/bridge-data');
  await mkdir(configDir, { recursive: true, mode: 0o700 });
  const tokenFile = join(configDir, 'discord-token');
  await writeFile(tokenFile, `${DISCORD_TOKEN}\n`, { mode: 0o600 });
  const lines = [
    `DISCORD_APPLICATION_ID=${APPLICATION_ID}`,
    `DISCORD_OWNER_ID=${OWNER_ID}`,
    `DISCORD_BOT_TOKEN_FILE=${tokenFile}`,
    `AGENT_BRIDGE_DATA_DIR=${dataDir}`,
    `T3_MCP_URL=${t3.mcpUrl}`,
  ];
  await writeFile(join(configDir, 'env'), `${lines.join('\n')}\n`, { mode: 0o600 });
  const database = await openBridgeDatabase(dataDir);
  await new SqliteDefaultModelRepository(database.db).save(MODEL);
  database.close();
};

const verificationOf = async (): Promise<string> => {
  const found = await harness.call('local.discordLaunch.verify', { source: 'terminal' });
  expect(found.status).toBe('found');
  return found.status === 'found' ? found.verificationId : '';
};

const saveTerminal = (verificationId: string) =>
  harness.request('local.discordLaunch.save', { verificationId, ownerId: null, confirmed: false });

const verifyTerminal = () => harness.request('local.discordLaunch.verify', { source: 'terminal' });

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  t3 = await FakeT3Server.start();
  harness = new DiscordLaunchHarness(dir, discord, t3);
  await createTerminalSetup();
  await harness.allow();
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await t3.stop();
  await dir.remove();
});

describe('taking over a setup made in the terminal', () => {
  it('is offered, copies the data after a confirmation and leaves the originals alone', async () => {
    const before = await originals();
    const offered = await harness.call('local.discordLaunch.state');
    expect(offered).toMatchObject({ application: null, canTakeOver: true });

    const found = await harness.call('local.discordLaunch.verify', { source: 'terminal' });
    expect(found).toMatchObject({ status: 'found', source: 'terminal', knownOwnerId: OWNER_ID });
    expect((await harness.call('local.discordLaunch.state')).application).toBeNull();
    await harness.call('local.discordLaunch.save', {
      verificationId: found.status === 'found' ? found.verificationId : '',
      ownerId: null,
      confirmed: false,
    });

    expect(await harness.call('local.discordLaunch.state')).toMatchObject({
      application: { id: APPLICATION_ID, ownerId: OWNER_ID },
      connection: { serverUrl: t3.mcpUrl, state: 'missing' },
      enabled: false,
      canTakeOver: false,
    });
    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(MODEL);
    expect(await originals()).toEqual(before);
  });

  it('takes the history also when Relay already has a database of its own', async () => {
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();

    expect((await saveTerminal(await verificationOf())).ok).toBe(true);

    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(MODEL);
  });

  it('asks for a new check when the terminal setup changed in the meantime', async () => {
    const verificationId = await verificationOf();
    const envFile = join(configDir, 'env');
    const changed = (await readFile(envFile, 'utf8')).replace(OWNER_ID, STRANGER_ID);
    await writeFile(envFile, changed, { mode: 0o600 });

    expect(await saveTerminal(verificationId)).toMatchObject({
      ok: false,
      error: { code: 'conflict', message: expect.stringContaining('Over ho znova') as string },
    });
    expect((await harness.call('local.discordLaunch.state')).canTakeOver).toBe(true);
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();
  });

  it('brings the data of Relay back when the settings cannot be saved', async () => {
    const terminal = new TerminalSetup({ HOME: dir.file('home') });
    const secrets = new NamespacedSecretStore(
      new EncryptedFileSecretStore(dir.file('other.bin'), new AesTestCipher()),
      'discord-launch',
    );
    const ownDir = dir.file('own');
    const takeover = new TerminalTakeover({
      terminal,
      settings: new DiscordSettingsStore(secrets),
      connections: new T3ConnectionStore(secrets),
      dataDir: ownDir,
      migrationsFolder: DISCORD_MIGRATIONS,
    });
    const refused = takeover.complete(await takeover.read(), () =>
      Promise.reject(new Error('disk is full')),
    );

    await expect(refused).rejects.toThrow('disk is full');
    expect(await readdir(ownDir)).toEqual(['agent-bridge.lock']);
    expect(await new T3ConnectionStore(secrets).load()).toBeNull();
  });

  it('keeps the lock of the terminal service it took over after its settings moved', async () => {
    await saveTerminal(await verificationOf());
    await rm(join(configDir, 'env'));
    const terminal = await acquireInstanceLock([dataDir]);
    await harness.call('local.discordLaunch.setEnabled', { enabled: true });
    await harness.reach('error');
    const { service } = await harness.call('local.discordLaunch.state');
    terminal.release();

    expect(service.lastProblem?.message).toContain('Služba už beží');
    expect(discord.identifies).toBe(0);
  });

  it('is refused while the terminal service runs', async () => {
    const terminal = await acquireInstanceLock([dataDir]);
    const refused = await verifyTerminal();
    terminal.release();

    expect(refused).toMatchObject({
      ok: false,
      error: { code: 'conflict', message: expect.stringContaining('Služba už beží') as string },
    });
    expect((await verifyTerminal()).ok).toBe(true);
  });

  it('does not run beside the terminal service even with its own application', async () => {
    const terminal = await acquireInstanceLock([dataDir]);
    await harness.setUp();
    await harness.call('local.discordLaunch.setEnabled', { enabled: true });
    await harness.reach('error');
    const { service } = await harness.call('local.discordLaunch.state');
    terminal.release();

    expect(service.lastProblem?.message).toContain('Služba už beží');
    expect(service.retryAt).not.toBeNull();
    expect(discord.identifies).toBe(0);
  });

  it('counts the connections beside the terminal data and explains unreadable settings', async () => {
    await harness.setUp();
    await harness.call('local.discordLaunch.setEnabled', { enabled: true });
    await vi.waitFor(() => {
      expect(discord.identifies).toBe(1);
    }, 15_000);
    await harness.call('local.discordLaunch.setEnabled', { enabled: false });
    await harness.reach('off');
    expect(await readdir(dataDir)).toContain('discord-connections.json');

    await writeFile(join(configDir, 'env'), 'DISCORD_OWNER_ID=me\n', { mode: 0o600 });
    const broken = await verifyTerminal();
    expect(broken).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(JSON.stringify(broken)).toContain('DISCORD_OWNER_ID');
  });
});
