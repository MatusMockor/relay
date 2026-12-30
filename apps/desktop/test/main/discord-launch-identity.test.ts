import { FakeT3Server } from '@relay/agent-launch/testing';
import { applicationResponse, type FakeDiscord, STRANGER_ID } from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscordLaunchHarness } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';

const MODEL = { instanceId: 'agent-1', driverKind: 'codex', model: 'model-1' };
const OTHER_APPLICATION_ID = '100000000000000009';
const OTHER_OWNER = { id: STRANGER_ID, username: 'eva', global_name: 'Eva', avatar: null };
const WITHIN = { timeout: 15_000, interval: 30 };

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;

const state = () => harness.call('local.discordLaunch.state');

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  t3 = await FakeT3Server.start();
  harness = new DiscordLaunchHarness(dir, discord, t3);
  await harness.setUp();
  await harness.signIn();
  await harness.call('local.discordLaunch.setDefaultModel', MODEL);
  await harness.call('local.discordLaunch.setEnabled', { enabled: true });
  await harness.reach('running');
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await t3.stop();
  await dir.remove();
});

describe('replacing the application of the Discord service', () => {
  it.each([
    ['another owner', { owner: OTHER_OWNER }],
    ['another application', { id: OTHER_APPLICATION_ID }],
  ])('starts from nothing with %s', async (_change, fields) => {
    harness.application = applicationResponse(fields);
    await harness.replace('fake.other-token_value');

    expect(await state()).toMatchObject({ enabled: false, connection: { state: 'missing' } });
    expect(t3.state.sessions.size).toBe(0);
    expect(await harness.call('local.discordLaunch.defaultModel')).toBeNull();
    await harness.reach('off');
    expect(discord.openSockets).toBe(0);
    expect(discord.identifies).toBe(1);

    await harness.call('local.discordLaunch.setEnabled', { enabled: true });
    await harness.reach('sign-in-required');
  });

  it('keeps the sign-in, the history and the service with a new token', async () => {
    await harness.replace('fake.other-token_value');

    await vi.waitFor(() => {
      expect(discord.identifies).toBe(2);
    }, WITHIN);
    await harness.reach('running');
    expect(await state()).toMatchObject({ enabled: true, connection: { state: 'active' } });
    expect(await harness.call('local.discordLaunch.defaultModel')).toEqual(MODEL);
    expect(t3.state.sessions.size).toBe(1);
  });
});
