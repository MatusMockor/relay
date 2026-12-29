import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { acquireInstanceLock } from '@relay/discord-bridge';
import {
  APPLICATION_ID,
  applicationResponse,
  type FakeDiscord,
  OWNER_ID,
  STRANGER_ID,
  TEAM,
} from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscordLaunchHarness } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';
import {
  createTerminalSetup,
  originalsOf,
  TERMINAL_MODEL,
  type TerminalFiles,
} from './support/terminal-setup';

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;
let terminalFiles: TerminalFiles;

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
  terminalFiles = await createTerminalSetup(dir, t3.mcpUrl);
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
    const before = await originalsOf(terminalFiles);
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
      connection: { serverUrl: null, state: 'missing' },
      defaultServerUrl: t3.mcpUrl,
      enabled: false,
      canTakeOver: false,
    });
    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(TERMINAL_MODEL);
    expect(await originalsOf(terminalFiles)).toEqual(before);
  });

  it('takes the history also when Relay already has a database of its own', async () => {
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();

    expect((await saveTerminal(await verificationOf())).ok).toBe(true);

    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(TERMINAL_MODEL);
  });

  it('takes no history for another owner of a team application', async () => {
    harness.application = applicationResponse({ team: TEAM });
    const before = await originalsOf(terminalFiles);
    const found = await harness.call('local.discordLaunch.verify', { source: 'terminal' });
    expect(found).toMatchObject({ knownOwnerId: OWNER_ID, historyOwnerId: OWNER_ID });

    await harness.call('local.discordLaunch.save', {
      verificationId: found.status === 'found' ? found.verificationId : '',
      ownerId: STRANGER_ID,
      confirmed: false,
    });

    expect((await harness.call('local.discordLaunch.state')).application).toMatchObject({
      ownerId: STRANGER_ID,
    });
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();
    expect(await originalsOf(terminalFiles)).toEqual(before);
  });

  it('takes no history of another application', async () => {
    harness.application = applicationResponse({ id: '100000000000000009' });
    const found = await harness.call('local.discordLaunch.verify', { source: 'terminal' });
    expect(found).toMatchObject({ historyOwnerId: null });
    expect((await saveTerminal(found.status === 'found' ? found.verificationId : '')).ok).toBe(
      true,
    );

    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();
  });

  it('asks for a new check when the terminal setup changed in the meantime', async () => {
    const verificationId = await verificationOf();
    const envFile = join(terminalFiles.configDir, 'env');
    const changed = (await readFile(envFile, 'utf8')).replace(OWNER_ID, STRANGER_ID);
    await writeFile(envFile, changed, { mode: 0o600 });

    expect(await saveTerminal(verificationId)).toMatchObject({
      ok: false,
      error: { code: 'conflict', message: expect.stringContaining('Over ho znova') as string },
    });
    expect((await harness.call('local.discordLaunch.state')).canTakeOver).toBe(true);
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();
  });

  it('keeps the lock of the terminal service it took over after its settings moved', async () => {
    await saveTerminal(await verificationOf());
    await rm(join(terminalFiles.configDir, 'env'));
    const terminal = await acquireInstanceLock([terminalFiles.dataDir]);
    await harness.call('local.discordLaunch.setEnabled', { enabled: true });
    await harness.reach('error');
    const { service } = await harness.call('local.discordLaunch.state');
    terminal.release();

    expect(service.lastProblem?.message).toContain('Služba už beží');
    expect(discord.identifies).toBe(0);
  });

  it('is refused while the terminal service runs', async () => {
    const terminal = await acquireInstanceLock([terminalFiles.dataDir]);
    const refused = await verifyTerminal();
    terminal.release();

    expect(refused).toMatchObject({
      ok: false,
      error: { code: 'conflict', message: expect.stringContaining('Služba už beží') as string },
    });
    expect((await verifyTerminal()).ok).toBe(true);
  });

  it('does not run beside the terminal service even with its own application', async () => {
    const terminal = await acquireInstanceLock([terminalFiles.dataDir]);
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
    expect(await readdir(terminalFiles.dataDir)).toContain('discord-connections.json');

    await writeFile(join(terminalFiles.configDir, 'env'), 'DISCORD_OWNER_ID=me\n', { mode: 0o600 });
    const broken = await verifyTerminal();
    expect(broken).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(JSON.stringify(broken)).toContain('DISCORD_OWNER_ID');
  });
});
