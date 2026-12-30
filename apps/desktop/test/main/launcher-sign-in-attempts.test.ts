import { FakeT3Server, FixedClock } from '@relay/agent-launch/testing';
import { DeviceSettingsStore, NamespacedSecretStore } from '@relay/local-runtime';
import { DeviceSettingsSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LauncherConnections } from '../../src/main/launcher/launcher-connections';
import { launcherHidden } from '../../src/main/launcher/launcher-visibility';
import { SignInAttempts } from '../../src/main/launcher/sign-in-attempts';
import { T3ConnectionStore } from '../../src/main/launcher/t3/t3-connection-store';
import { EncryptedFileSecretStore } from '../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../src/main/storage/json-file';
import { VisibilityGuard } from '../../src/main/visibility/visibility-guard';
import { AesTestCipher } from './support/aes-test-cipher';
import { LauncherHarness, PAIRING_CODE } from './support/launcher-harness';
import { createTestLogger } from './support/memory-log-sink';
import { createTempDir, type TempDir } from './support/temp-dir';

const LAST_STEP = 't3_environment_links';
const SLOW_MS = 800;
const CANCELLED = 'Prihlásenie bolo zrušené.';

let dir: TempDir;
let slow: FakeT3Server;
let other: FakeT3Server;
let harness: LauncherHarness;

const connection = () => harness.call('local.launcher.connection');

const startSlowSignIn = async () => {
  slow.addPairingCode(PAIRING_CODE);
  slow.failNext(LAST_STEP, { type: 'delay', milliseconds: SLOW_MS });
  const result = harness.request('local.launcher.signIn', {
    serverUrl: slow.mcpUrl,
    pairingCode: PAIRING_CODE,
    allowEdits: true,
  });
  await vi.waitFor(() => {
    expect(slow.callsTo(LAST_STEP)).toHaveLength(1);
  });
  return { result };
};

const signInElsewhere = () => {
  other.addPairingCode(PAIRING_CODE);
  return harness.call('local.launcher.signIn', {
    serverUrl: other.mcpUrl,
    pairingCode: PAIRING_CODE,
    allowEdits: false,
  });
};

beforeEach(async () => {
  dir = await createTempDir();
  slow = await FakeT3Server.start({ environmentId: 'env-slow' });
  other = await FakeT3Server.start({ environmentId: 'env-other' });
  harness = new LauncherHarness(dir, slow);
  await harness.enable();
});

afterEach(async () => {
  await slow.stop();
  await other.stop();
  await dir.remove();
});

describe('a T3 Code sign-in that is still running', () => {
  it.each([
    ['T3 Code is hidden', () => harness.enable(false)],
    [
      'T3 Code is hidden and shown again',
      async () => {
        await harness.enable(false);
        await harness.enable();
      },
    ],
    ['the dialog is closed', () => harness.call('local.launcher.cancelSignIn')],
    ['the user signs out', () => harness.call('local.launcher.signOut')],
  ])('saves nothing and gives the access back when %s', async (_case, stop) => {
    const { result } = await startSlowSignIn();
    await stop();

    expect(await result).toMatchObject({ ok: false, error: { message: CANCELLED } });
    expect(slow.state.sessions.size).toBe(0);
    await harness.enable();
    expect(await connection()).toMatchObject({ state: 'missing', allowsEdits: false });
  });

  it('never replaces the server and the permissions of a newer sign-in', async () => {
    const { result } = await startSlowSignIn();
    const newer = await signInElsewhere();

    expect(newer).toMatchObject({ status: 'signed-in' });
    expect(await result).toMatchObject({ ok: false, error: { message: CANCELLED } });
    expect(await connection()).toMatchObject({
      serverUrl: other.mcpUrl,
      state: 'active',
      allowsEdits: false,
    });
    expect(slow.state.sessions.size).toBe(0);
    expect(other.state.sessions.size).toBe(1);
  });

  it('leaves the previous sign-in alone when it is cancelled', async () => {
    await signInElsewhere();
    const { result } = await startSlowSignIn();
    await harness.call('local.launcher.cancelSignIn');

    expect(await result).toMatchObject({ ok: false });
    expect(await connection()).toMatchObject({ serverUrl: other.mcpUrl, state: 'active' });
    expect(other.state.sessions.size).toBe(1);
  });

  it('is cancelled even before it contacted T3 Code', async () => {
    slow.addPairingCode(PAIRING_CODE);
    const attempt = harness.request('local.launcher.signIn', {
      serverUrl: slow.mcpUrl,
      pairingCode: PAIRING_CODE,
      allowEdits: true,
    });
    await harness.call('local.launcher.cancelSignIn');

    expect(await attempt).toMatchObject({ ok: false, error: { message: CANCELLED } });
    expect(slow.state.sessions.size).toBe(0);
    expect((await connection()).state).toBe('missing');
  });
});

describe('T3 Code hidden right before the sign-in is saved', () => {
  it('refuses the write and gives the access back', async () => {
    const settings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    const secrets = new EncryptedFileSecretStore(dir.file('late.bin'), new AesTestCipher());
    const connections = new LauncherConnections({
      store: new T3ConnectionStore(new NamespacedSecretStore(secrets, 'launcher')),
      attempts: new SignInAttempts(new VisibilityGuard(settings, launcherHidden)),
      clock: new FixedClock('2026-12-29T10:00:00.000Z'),
      logger: createTestLogger().logger,
      clientName: 'Relay',
    });
    slow.addPairingCode(PAIRING_CODE);

    await expect(
      connections.signIn(
        { serverUrl: slow.mcpUrl, pairingCode: PAIRING_CODE, allowEdits: false },
        async (write) => {
          expect(slow.state.sessions.size).toBe(1);
          await settings.update({ hiddenSources: ['t3'] });
          await write();
        },
      ),
    ).rejects.toThrow(CANCELLED);

    expect((await connections.current()).state).toBe('missing');
    expect(slow.state.sessions.size).toBe(0);
  });
});
