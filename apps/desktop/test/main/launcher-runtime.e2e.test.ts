import { FakeT3Server } from '@relay/agent-launch/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PAIRING_CODE, slackSource } from './support/launcher-harness';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

describe('agent launcher in the local runtime', () => {
  let dir: TempDir;
  let t3: FakeT3Server;
  let harness: LocalRuntimeHarness;

  beforeEach(async () => {
    dir = await createTempDir();
    t3 = await FakeT3Server.start();
    harness = startLocalRuntime(dir);
  });

  afterEach(async () => {
    await harness.close();
    await t3.stop();
    await dir.remove();
  });

  it('refuses to open while T3 Code is hidden', async () => {
    const { bridge } = harness;
    await bridge.invoke('settings.device.set', { hiddenSources: ['t3'] });
    expect(await bridge.invoke('local.launcher.open', slackSource())).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    });
    await bridge.invoke('settings.device.set', { hiddenSources: [] });
    expect(await bridge.invoke('local.launcher.open', slackSource())).toMatchObject({ ok: true });
  });

  it('keeps the session away from the renderer secret channel', async () => {
    const { bridge } = harness;
    t3.addPairingCode(PAIRING_CODE);
    expect(
      await bridge.invoke('local.launcher.signIn', {
        serverUrl: t3.mcpUrl,
        pairingCode: PAIRING_CODE,
        allowEdits: false,
      }),
    ).toMatchObject({ ok: true, data: { status: 'signed-in' } });
    expect(await bridge.invoke('secure.get', { key: 't3-connection' })).toMatchObject({
      ok: true,
      data: { value: null },
    });
  });
});
