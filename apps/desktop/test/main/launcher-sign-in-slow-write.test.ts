import { FakeT3Server } from '@relay/agent-launch/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeldCipher } from './support/held-cipher';
import { LauncherHarness, PAIRING_CODE } from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const LAST_STEP = 't3_environment_links';
const CANCELLED = { ok: false, error: { message: 'Prihlásenie bolo zrušené.' } };

let dir: TempDir;
let kept: FakeT3Server;
let refused: FakeT3Server;
let cipher: HeldCipher;
let harness: LauncherHarness;

const connection = () => harness.call('local.launcher.connection');

const signInTo = (server: FakeT3Server, allowEdits: boolean) => {
  server.addPairingCode(PAIRING_CODE);
  return harness.request('local.launcher.signIn', {
    serverUrl: server.mcpUrl,
    pairingCode: PAIRING_CODE,
    allowEdits,
  });
};

const startWriting = async () => {
  const write = cipher.holdNextWrite();
  const result = signInTo(refused, true);
  await write.reached;
  return { result, write };
};

const interruptions: readonly (readonly [string, () => Promise<unknown>])[] = [
  ['T3 Code is hidden', () => harness.enable(false)],
  ['the dialog is closed', () => harness.call('local.launcher.cancelSignIn')],
];

beforeEach(async () => {
  dir = await createTempDir();
  kept = await FakeT3Server.start({ environmentId: 'env-kept' });
  refused = await FakeT3Server.start({ environmentId: 'env-refused' });
  cipher = new HeldCipher();
  harness = new LauncherHarness(dir, kept, cipher);
  await harness.enable();
});

afterEach(async () => {
  await kept.stop();
  await refused.stop();
  await dir.remove();
});

describe('a T3 Code sign-in that is just being written', () => {
  it.each(interruptions)('gives way to the previous sign-in when %s', async (_case, interrupt) => {
    expect(await signInTo(kept, false)).toMatchObject({ ok: true });
    const { result, write } = await startWriting();
    await interrupt();
    write.release();

    expect(await result).toMatchObject(CANCELLED);
    expect(refused.state.sessions.size).toBe(0);
    expect(kept.state.sessions.size).toBe(1);
    await harness.enable();
    const original = { serverUrl: kept.mcpUrl, state: 'active', allowsEdits: false };
    expect(await connection()).toMatchObject(original);
    harness.restart();
    expect(await connection()).toMatchObject(original);
  });

  it.each(interruptions)('leaves nothing behind when %s', async (_case, interrupt) => {
    const { result, write } = await startWriting();
    await interrupt();
    write.release();

    expect(await result).toMatchObject(CANCELLED);
    expect(refused.state.sessions.size).toBe(0);
    await harness.enable();
    harness.restart();
    expect(await connection()).toMatchObject({ serverUrl: null, state: 'missing' });
  });

  it('is never seen by a reader once it is cancelled', async () => {
    await signInTo(kept, false);
    const { result, write } = await startWriting();
    await harness.call('local.launcher.cancelSignIn');
    const seen = connection();
    write.release();

    expect(await seen).toMatchObject({ serverUrl: kept.mcpUrl, allowsEdits: false });
    expect(await result).toMatchObject(CANCELLED);
  });

  it('is taken back before a newer sign-in is written', async () => {
    await signInTo(kept, false);
    const [original = ''] = [...kept.state.sessions.keys()];
    const older = await startWriting();
    const newer = signInTo(kept, false);
    await vi.waitFor(() => {
      expect(kept.callsTo(LAST_STEP)).toHaveLength(2);
    });
    older.write.release();

    expect(await older.result).toMatchObject(CANCELLED);
    expect(await newer).toMatchObject({ ok: true, data: { status: 'signed-in' } });
    expect(await connection()).toMatchObject({
      serverUrl: kept.mcpUrl,
      state: 'active',
      allowsEdits: false,
    });
    expect(refused.state.sessions.size).toBe(0);
    await vi.waitFor(() => {
      expect(kept.state.sessions.has(original)).toBe(false);
    });
    expect(kept.state.sessions.size).toBe(1);
  });

  it('ends signed out when the user signs out meanwhile', async () => {
    await signInTo(kept, false);
    const { result, write } = await startWriting();
    const signedOut = harness.call('local.launcher.signOut');
    write.release();

    expect(await result).toMatchObject(CANCELLED);
    expect(await signedOut).toMatchObject({ revoked: true, connection: { state: 'missing' } });
    expect(kept.state.sessions.size).toBe(0);
    expect(refused.state.sessions.size).toBe(0);
  });
});
