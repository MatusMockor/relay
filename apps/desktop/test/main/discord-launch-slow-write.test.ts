import { FakeT3Server } from '@relay/agent-launch/testing';
import type { FakeDiscord } from '@relay/discord-bridge/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiscordLaunchHarness, PAIRING_CODE } from './support/discord-launch-harness';
import { startFakeDiscord } from './support/discord-service';
import { HeldCipher } from './support/held-cipher';
import { createTempDir, type TempDir } from './support/temp-dir';

let dir: TempDir;
let discord: FakeDiscord;
let kept: FakeT3Server;
let refused: FakeT3Server;
let cipher: HeldCipher;
let harness: DiscordLaunchHarness;

const hide = (hiddenSources: ('discord' | 't3')[]) => () =>
  harness.call('settings.device.set', { hiddenSources });

const connection = async () => (await harness.call('local.discordLaunch.state')).connection;

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  kept = await FakeT3Server.start({ environmentId: 'env-kept' });
  refused = await FakeT3Server.start({ environmentId: 'env-refused' });
  cipher = new HeldCipher();
  harness = new DiscordLaunchHarness(dir, discord, kept, cipher);
  await harness.setUp();
});

afterEach(async () => {
  await harness.close();
  await discord.close();
  await kept.stop();
  await refused.stop();
  await dir.remove();
});

describe('a T3 Code sign-in of the Discord service that is just being written', () => {
  it.each([
    ['T3 Code is hidden', hide(['t3'])],
    ['Discord is hidden', hide(['discord'])],
    ['its form is closed', () => harness.call('local.discordLaunch.cancelSignIn')],
  ])('gives way to the previous sign-in when %s', async (_case, interrupt) => {
    await harness.signIn();
    refused.addPairingCode(PAIRING_CODE);
    const write = cipher.holdNextWrite();
    const result = harness.request('local.discordLaunch.signIn', {
      serverUrl: refused.mcpUrl,
      pairingCode: PAIRING_CODE,
    });
    await write.reached;
    await interrupt();
    write.release();

    expect(await result).toMatchObject({
      ok: false,
      error: { message: 'Prihlásenie bolo zrušené.' },
    });
    await hide([])();
    expect(await connection()).toMatchObject({ serverUrl: kept.mcpUrl, state: 'active' });
    expect(kept.state.sessions.size).toBe(1);
    expect(refused.state.sessions.size).toBe(0);
    await harness.reopen();
    expect(await connection()).toMatchObject({ serverUrl: kept.mcpUrl, state: 'active' });
  });
});
