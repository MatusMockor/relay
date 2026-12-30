import { fakeProject, FakeT3Server } from '@relay/agent-launch/testing';
import { CHANNEL_ID, type FakeDiscord, GUILD_ID } from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCheck } from './support/discord-check-sender';
import { DiscordLaunchHarness } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';

const TEXT = 'Tajný export padá pri väčšom projekte';
const PROJECT = 'Projekt alpha';

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;

const list = () => harness.call('local.discordChecks.list');

const run = async (): Promise<void> => {
  await harness.setUp();
  await harness.signIn();
  await harness.call('local.discordLaunch.setEnabled', { enabled: true });
  await harness.reach('running');
};

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  t3 = await FakeT3Server.start();
  t3.state.local.projects = [fakeProject({ id: 'alpha', title: PROJECT })];
  harness = new DiscordLaunchHarness(dir, discord, t3);
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await t3.stop();
  await dir.remove();
});

describe('checks started from Discord', () => {
  it('are none before anything is set up', async () => {
    expect(await list()).toEqual([]);
  });

  it('are listed with their thread, reported when they start and never logged', async () => {
    await run();
    const events: unknown[] = [];
    const unsubscribe = harness.rendererBridge.subscribe('local.discordChecks.changes', {
      onEvent: (event) => events.push(event),
    });
    await vi.waitFor(() => {
      expect(events).toEqual([{ type: 'changed' }]);
    });

    await startCheck(discord, { id: '71', text: TEXT, project: PROJECT });
    await vi.waitFor(
      async () => {
        expect(await list()).toMatchObject([{ outcome: { status: 'started' } }]);
        expect(events.length).toBeGreaterThan(1);
      },
      { timeout: 15_000, interval: 30 },
    );
    unsubscribe();

    const [thread] = t3.state.threads;
    expect(await list()).toMatchObject([
      {
        serverId: GUILD_ID,
        channelId: CHANNEL_ID,
        channelName: 'general',
        excerpt: TEXT,
        action: 'check',
        project: PROJECT,
        outcome: {
          status: 'started',
          environmentId: thread?.environmentId,
          threadId: thread?.threadId,
        },
      },
    ]);
    expect(JSON.stringify(harness.logs.records)).not.toContain('Tajný');
  });

  it('stay listed after the service is off and launching is hidden', async () => {
    await run();
    await startCheck(discord, { id: '72', text: TEXT, project: PROJECT });
    await vi.waitFor(
      async () => {
        expect(await list()).toMatchObject([{ outcome: { status: 'started' } }]);
      },
      { timeout: 15_000, interval: 30 },
    );

    await harness.call('local.discordLaunch.setEnabled', { enabled: false });
    await harness.reach('off');
    expect(await list()).toHaveLength(1);
    await harness.allow(false);
    expect(await list()).toHaveLength(1);
  });
});
