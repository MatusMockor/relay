import { fakeProject, FakeT3Server } from '@relay/agent-launch/testing';
import {
  openBridgeDatabase,
  SqliteLaunchDetailsRepository,
  SqliteLaunchRecordRepository,
  TerminalSetup,
} from '@relay/discord-bridge';
import { CHANNEL_ID, type FakeDiscord, GUILD_ID } from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCheck } from './support/discord-check-sender';
import { DiscordLaunchHarness } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';
import { createTerminalSetup } from './support/terminal-setup';

const TEXT = 'Tajný export padá pri väčšom projekte';
const HOUR_MS = 60 * 60_000;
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

const hide = (hiddenSources: ('discord' | 't3')[]) =>
  harness.call('settings.device.set', { hiddenSources });

const startedOne = async (id: string): Promise<void> => {
  await startCheck(discord, { id, text: TEXT, project: PROJECT });
  await vi.waitFor(
    async () => {
      expect(await list()).toMatchObject([{ excerpt: TEXT, outcome: { status: 'started' } }]);
    },
    { timeout: 15_000, interval: 30 },
  );
};

const sockets = (count: number) =>
  vi.waitFor(() => {
    expect(discord.openSockets).toBe(count);
  }, 15_000);

const recordInTerminal = async (dataDir: string): Promise<void> => {
  const database = await openBridgeDatabase(dataDir);
  const records = new SqliteLaunchRecordRepository(database.db);
  const launch = (requestKey: string, ageMs: number) =>
    records.save({
      requestKey,
      sourceFingerprint: requestKey,
      container: {
        kind: 'discord',
        workspaceId: GUILD_ID,
        containerId: CHANNEL_ID,
        name: 'general',
        url: null,
      },
      choice: {
        environmentId: 'env-1',
        projectId: 'alpha',
        folderPath: null,
        instanceId: 'agent-1',
        model: 'model-1',
        action: 'check',
      },
      remember: false,
      outcome: {
        status: 'started',
        environmentId: 'env-1',
        threadId: requestKey,
        url: `https://t3.example.test/threads/env-1/${requestKey}`,
      },
      isFollowUpPending: false,
      createdAt: new Date(Date.now() - ageMs).toISOString(),
    });
  await launch('before-details', 2 * HOUR_MS);
  await launch('described', HOUR_MS);
  await launch('too-old', 15 * 24 * HOUR_MS);
  await new SqliteLaunchDetailsRepository(database.db).save({
    requestKey: 'described',
    excerpt: TEXT,
    projectTitle: PROJECT,
    modelLabel: 'Agent - Model 1',
  });
  database.close();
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
    await startedOne('72');

    await harness.call('local.discordLaunch.setEnabled', { enabled: false });
    await harness.reach('off');
    expect(await list()).toHaveLength(1);
    await harness.allow(false);
    expect(await list()).toHaveLength(1);
  });

  it('leave the hidden Discord known as set up', async () => {
    expect(await harness.call('local.sources.setUp')).toEqual([]);
    await harness.setUp();

    await hide(['discord']);

    expect(await harness.call('local.sources.setUp')).toEqual(['discord']);
  });

  it('leave the terminal setup of the hidden Discord alone', async () => {
    await createTerminalSetup(dir, t3.mcpUrl);
    await hide(['discord']);
    const looked = vi.spyOn(TerminalSetup.prototype, 'exists');

    expect(await harness.call('local.sources.setUp')).toEqual([]);

    expect(looked).not.toHaveBeenCalled();
    looked.mockRestore();
  });

  it('are closed and the service stops while Discord is hidden', async () => {
    await run();
    await startedOne('73');

    await hide(['discord']);
    await sockets(0);
    const errors: unknown[] = [];
    const events: unknown[] = [];
    harness.rendererBridge.subscribe('local.discordChecks.changes', {
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
    });
    await vi.waitFor(() => {
      expect(errors).toHaveLength(1);
    });
    expect(events).toEqual([]);
    for (const channel of ['local.discordChecks.list', 'local.discordLaunch.state'] as const) {
      expect(await harness.request(channel)).toEqual({
        ok: false,
        error: expect.objectContaining({ message: 'Discord je v Relay skrytý.' }) as unknown,
      });
    }

    await hide([]);
    await harness.reach('running');
    expect((await harness.call('local.discordLaunch.state')).enabled).toBe(true);
    expect(await list()).toHaveLength(1);
  });

  it.each([
    ['local.discordChecks.changes', ['discord']],
    ['local.discordLaunch.changes', ['t3']],
  ] as const)('end the open stream %s once %s is hidden', async (channel, hidden) => {
    await harness.setUp();
    const events: unknown[] = [];
    const ended: string[] = [];
    harness.rendererBridge.subscribe(channel, {
      onEvent: (event) => events.push(event),
      onEnd: () => ended.push(channel),
    });
    await vi.waitFor(() => {
      expect(events.length).toBeGreaterThan(0);
    });
    expect(ended).toEqual([]);

    await hide([...hidden]);

    await vi.waitFor(() => {
      expect(ended).toEqual([channel]);
    });
  });

  it('leave a service that was off also off when Discord is shown again', async () => {
    await harness.setUp();
    await harness.signIn();
    await hide(['discord']);
    await hide([]);

    expect(await harness.call('local.discordLaunch.state')).toMatchObject({
      enabled: false,
      service: { state: 'off' },
    });
    expect(discord.identifies).toBe(0);
  });

  it('are taken over from a service that used to run from the terminal', async () => {
    const { dataDir } = await createTerminalSetup(dir, t3.mcpUrl);
    await recordInTerminal(dataDir);
    await harness.allow();
    expect(await list()).toEqual([]);

    const found = await harness.call('local.discordLaunch.verify', { source: 'terminal' });
    await harness.call('local.discordLaunch.save', {
      verificationId: found.status === 'found' ? found.verificationId : '',
      ownerId: null,
      confirmed: false,
    });

    expect(await list()).toMatchObject([
      { key: 'described', excerpt: TEXT, project: PROJECT, outcome: { threadId: 'described' } },
      { key: 'before-details', excerpt: null, project: null, channelName: 'general' },
    ]);
  });
});
