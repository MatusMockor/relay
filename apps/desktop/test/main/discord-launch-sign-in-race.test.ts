import { FakeT3Server } from '@relay/agent-launch/testing';
import { applicationResponse, type FakeDiscord, STRANGER_ID } from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { DiscordLaunchHarness, PAIRING_CODE } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { createTempDir, type TempDir } from './support/temp-dir';

const LAST_STEP = 't3_environment_links';
const SLOW_MS = 1_500;
const CANCELLED = 'Prihlásenie bolo zrušené.';
const OTHER_OWNER = { id: STRANGER_ID, username: 'eva', global_name: 'Eva', avatar: null };

let dir: TempDir;
let discord: FakeDiscord;
let t3: FakeT3Server;
let harness: DiscordLaunchHarness;

const connection = async () => (await harness.call('local.discordLaunch.state')).connection;

const startSlowSignIn = async () => {
  t3.addPairingCode(PAIRING_CODE);
  t3.failNext(LAST_STEP, { type: 'delay', milliseconds: SLOW_MS });
  let isPending = true;
  const result = harness
    .request('local.discordLaunch.signIn', { serverUrl: t3.mcpUrl, pairingCode: PAIRING_CODE })
    .finally(() => {
      isPending = false;
    });
  await vi.waitFor(() => {
    expect(t3.callsTo(LAST_STEP)).toHaveLength(1);
  });
  return { result, isPending: () => isPending };
};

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

describe('a T3 Code sign-in that is still running during a replacement', () => {
  it('is thrown away when another owner took over', async () => {
    const signIn = await startSlowSignIn();
    harness.application = applicationResponse({ owner: OTHER_OWNER });
    await harness.replace('fake.other-token_value');
    expect(signIn.isPending()).toBe(true);

    expect(await signIn.result).toMatchObject({
      ok: false,
      error: { code: 'conflict', message: expect.stringContaining('Prihlás sa znova') as string },
    });
    expect((await connection()).state).toBe('missing');
    expect(t3.state.sessions.size).toBe(0);

    await harness.signIn();
    expect((await connection()).state).toBe('active');
  });

  it('is kept when only the token changed', async () => {
    const signIn = await startSlowSignIn();
    await harness.replace('fake.other-token_value');
    expect(signIn.isPending()).toBe(true);

    expect(await signIn.result).toMatchObject({ ok: true, data: { status: 'signed-in' } });
    expect((await connection()).state).toBe('active');
  });
});

describe('a T3 Code sign-in of the Discord service that is still running', () => {
  const hide = (hiddenSources: ('discord' | 't3')[]) => () =>
    harness.call('settings.device.set', { hiddenSources });

  it.each([
    ['T3 Code is hidden', hide(['t3'])],
    ['Discord is hidden', hide(['discord'])],
    ['its form is closed', () => harness.call('local.discordLaunch.cancelSignIn')],
    ['the user signs out', () => harness.call('local.discordLaunch.signOut')],
  ])('saves nothing and gives the access back when %s', async (_case, stop) => {
    const signIn = await startSlowSignIn();
    await stop();
    expect(signIn.isPending()).toBe(true);

    expect(await signIn.result).toMatchObject({ ok: false, error: { message: CANCELLED } });
    expect(t3.state.sessions.size).toBe(0);
    await hide([])();
    expect((await connection()).state).toBe('missing');
  });

  it('never replaces the server of a newer sign-in', async () => {
    const other = await FakeT3Server.start({ environmentId: 'env-other' });
    onTestFinished(() => other.stop());
    other.addPairingCode(PAIRING_CODE);
    const older = await startSlowSignIn();
    const newer = await harness.call('local.discordLaunch.signIn', {
      serverUrl: other.mcpUrl,
      pairingCode: PAIRING_CODE,
    });
    expect(newer).toMatchObject({ status: 'signed-in' });
    expect(older.isPending()).toBe(true);

    expect(await older.result).toMatchObject({ ok: false, error: { message: CANCELLED } });
    expect(await connection()).toMatchObject({ serverUrl: other.mcpUrl, state: 'active' });
    expect(t3.state.sessions.size).toBe(0);
  });
});
