import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FakeT3Server } from '@relay/agent-launch/testing';
import type { FakeDiscord } from '@relay/discord-bridge/testing';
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

const INTERRUPTED = '3f0e4c52-6d0b-4a44-9a53-0c6f3a1f7a10';

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;
let terminal: TerminalFiles;

const relayFolder = (name = ''): string => join(dir.file('discord-launch'), name);

const relayData = (): Promise<string[]> => readdir(relayFolder()).catch(() => []);

const verifyTerminal = async (): Promise<string> => {
  const found = await harness.call('local.discordLaunch.verify', { source: 'terminal' });
  expect(found.status).toBe('found');
  return found.status === 'found' ? found.verificationId : '';
};

const save = (verificationId: string) =>
  harness.request('local.discordLaunch.save', { verificationId, ownerId: null, confirmed: false });

const expectUntouched = async (before: Record<string, string>): Promise<void> => {
  expect(await relayData()).toEqual([]);
  expect(await harness.call('local.discordLaunch.state')).toMatchObject({
    application: null,
    canTakeOver: true,
  });
  expect(await originalsOf(terminal)).toEqual(before);
};

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  t3 = await FakeT3Server.start();
  harness = new DiscordLaunchHarness(dir, discord, t3);
  terminal = await createTerminalSetup(dir, t3.mcpUrl);
  await harness.allow();
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await t3.stop();
  await dir.remove();
});

describe('a takeover that did not finish', () => {
  it('leaves nothing behind when the settings cannot be saved and works the next time', async () => {
    const before = await originalsOf(terminal);
    const verificationId = await verifyTerminal();
    expect((await harness.call('local.discordLaunch.state')).application).toBeNull();
    await mkdir(dir.file('secrets.bin'));

    expect((await save(verificationId)).ok).toBe(false);
    await expectUntouched(before);

    await rm(dir.file('secrets.bin'), { recursive: true });
    expect((await save(verificationId)).ok).toBe(true);
    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(TERMINAL_MODEL);
    expect(await relayData()).toHaveLength(1);
  });

  it('leaves nothing behind when the database cannot be copied', async () => {
    await writeFile(join(terminal.dataDir, 'agent-bridge.sqlite'), 'broken', { mode: 0o600 });
    const before = await originalsOf(terminal);

    expect(await save(await verifyTerminal())).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('sa nepodarilo prečítať') as string },
    });
    await expectUntouched(before);
  });

  it('is removed at the next start when Relay was killed before it saved the settings', async () => {
    const before = await originalsOf(terminal);
    await harness.close();
    await mkdir(relayFolder(INTERRUPTED), { recursive: true });
    await writeFile(relayFolder(`${INTERRUPTED}/agent-bridge.sqlite`), 'half of a copy');
    await writeFile(relayFolder(`${INTERRUPTED}.unfinished`), '');
    await harness.reopen();

    await vi.waitFor(async () => {
      expect(await relayData()).toEqual([]);
    });
    await expectUntouched(before);
  });

  it('is finished at the next start when Relay was killed after it saved the settings', async () => {
    expect((await save(await verifyTerminal())).ok).toBe(true);
    const [folder = ''] = await relayData();
    await harness.close();
    await writeFile(relayFolder(`${folder}.unfinished`), '');
    await harness.reopen();

    await vi.waitFor(async () => {
      expect(await relayData()).toEqual([folder]);
    });
    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(TERMINAL_MODEL);
  });

  it('is refused when the terminal service keeps its data in the folder of Relay', async () => {
    await createTerminalSetup(dir, t3.mcpUrl, 'discord-launch/terminal');

    expect(
      await harness.request('local.discordLaunch.verify', { source: 'terminal' }),
    ).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('kde ich má Relay') as string },
    });
    expect(await relayData()).toEqual(['terminal']);
  });
});
