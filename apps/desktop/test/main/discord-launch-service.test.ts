import { FakeT3Server } from '@relay/agent-launch/testing';
import type { FakeDiscord } from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscordLaunchHarness } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;

const enable = (enabled = true) => harness.call('local.discordLaunch.setEnabled', { enabled });

const connections = (count: number) =>
  vi.waitFor(() => {
    expect(discord.openSockets).toBe(count);
  }, 15_000);

const identified = (times: number) =>
  vi.waitFor(() => {
    expect(discord.identifies).toBe(times);
  }, 15_000);

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  t3 = await FakeT3Server.start();
  harness = new DiscordLaunchHarness(dir, discord, t3);
  await harness.setUp();
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await t3.stop();
  await dir.remove();
});

describe('the Discord service run by Relay', () => {
  it('asks for a sign-in, runs after it without a new connection and stops', async () => {
    const events: unknown[] = [];
    const unsubscribe = harness.rendererBridge.subscribe('local.discordLaunch.changes', {
      onEvent: (event) => events.push(event),
    });
    await enable();
    await harness.reach('sign-in-required');
    await connections(1);
    await harness.signIn();
    await harness.reach('running');
    await identified(1);
    expect(events).toContainEqual({ type: 'changed' });
    unsubscribe();

    await enable(false);
    await harness.reach('off');
    await connections(0);
  });

  it('starts by itself with Relay only when it was left on', async () => {
    await harness.reopen();
    expect((await harness.call('local.discordLaunch.state')).service.state).toBe('off');
    await enable();
    await identified(1);
    await harness.reopen();
    await identified(2);

    expect((await harness.call('local.discordLaunch.state')).enabled).toBe(true);
    expect(discord.openSockets).toBe(1);
    await harness.close();
    await connections(0);
  });

  it('stops when launching is switched off in Relay', async () => {
    await enable();
    await connections(1);
    await harness.allow(false);
    await connections(0);
    await harness.allow();
    await connections(1);
  });

  it('shows a refused token and runs again with a new one', async () => {
    discord.closeOnIdentify = 4004;
    await enable();
    await harness.reach('error');
    const { service } = await harness.call('local.discordLaunch.state');
    expect(service).toMatchObject({
      retryAt: null,
      lastProblem: { message: 'Discord token odmietol. Vlož nový token bota.' },
    });

    discord.closeOnIdentify = null;
    const verificationId = await harness.verify('fake.other-token_value');
    const save = { verificationId, ownerId: null };
    await harness.call('local.discordLaunch.save', { ...save, confirmed: false });
    await harness.call('local.discordLaunch.save', { ...save, confirmed: true });
    await harness.reach('sign-in-required');
    await connections(1);
  });

  it('starts again on request after an error', async () => {
    discord.closeOnIdentify = 4004;
    await enable();
    await harness.reach('error');
    discord.closeOnIdentify = null;
    await harness.call('local.discordLaunch.restart');

    await harness.reach('sign-in-required');
  });
});
