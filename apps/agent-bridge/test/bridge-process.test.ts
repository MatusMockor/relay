import { once } from 'node:events';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { LAUNCHER, spawnWithReadOnlyCheckout } from './support/bridge-process';
import { CliHarness, PAIRING_CODE } from './support/cli-harness';

const environmentOf = async (harness: CliHarness): Promise<Record<string, string>> => ({
  ...harness.env,
  AGENT_BRIDGE_DATA_DIR: await realpath(harness.dataDir),
});

describe('agent-bridge as a real process that may write only to its data directory', () => {
  it.each(['SIGTERM', 'SIGINT'] as const)('starts and stops cleanly after %s', async (signal) => {
    const harness = await CliHarness.start();
    await harness.signIn();
    const { child, output } = await spawnWithReadOnlyCheckout({
      command: process.execPath,
      args: ['--import', 'tsx', 'test/support/start-bridge-process.ts'],
      env: {
        ...(await environmentOf(harness)),
        FAKE_DISCORD_API_URL: harness.discord.apiUrl,
        TSX_DISABLE_CACHE: '1',
      },
      writableDir: harness.dataDir,
    });
    await vi.waitFor(
      () => {
        expect(output.text).toContain('"event":"gateway-ready"');
      },
      { timeout: 10_000 },
    );
    child.kill(signal);

    expect(await once(child, 'exit')).toEqual([0, null]);
    expect(output.text).toContain('"event":"bridge-stopped"');
  });

  it('signs in through the launcher with a piped code', async () => {
    const harness = await CliHarness.start();
    harness.t3.addPairingCode(PAIRING_CODE);
    const envFile = join(harness.dataDir, 'env');
    const lines = Object.entries(await environmentOf(harness)).map(
      ([name, value]) => `${name}=${value}`,
    );
    await writeFile(envFile, lines.join('\n'), { mode: 0o600 });
    const { child, output } = await spawnWithReadOnlyCheckout({
      command: LAUNCHER,
      args: ['t3-sign-in'],
      env: { AGENT_BRIDGE_ENV_FILE: envFile },
      writableDir: harness.dataDir,
    });
    child.stdin?.end(`${PAIRING_CODE}\n`);

    expect(await once(child, 'exit'), output.text).toEqual([0, null]);
    expect(output.text).toContain('Prihlásenie platí do');
    const session = join(harness.dataDir, 't3-session.json');
    expect((await stat(session)).mode & 0o777).toBe(0o600);
    expect(await readFile(session, 'utf8')).toContain('accessToken');
  });
});
