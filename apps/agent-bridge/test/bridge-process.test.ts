import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { CliHarness, PAIRING_CODE } from './support/cli-harness';
import { MemoryOutput } from './support/memory-output';

const APP_DIR = fileURLToPath(new URL('..', import.meta.url));
const VITE_NODE = join(APP_DIR, 'node_modules/vite-node/vite-node.mjs');

const collect = (child: ChildProcess): MemoryOutput => {
  const output = new MemoryOutput();
  child.stdout?.pipe(output, { end: false });
  child.stderr?.pipe(output, { end: false });
  onTestFinished(() => {
    child.kill('SIGKILL');
  });
  return output;
};

describe('agent-bridge as a real process', () => {
  it.each(['SIGTERM', 'SIGINT'] as const)('shuts down cleanly after %s', async (signal) => {
    const harness = await CliHarness.start();
    await harness.signIn();
    const child = spawn(
      process.execPath,
      [VITE_NODE, '--script', 'test/support/start-bridge-process.ts'],
      {
        cwd: APP_DIR,
        env: { ...process.env, ...harness.env, FAKE_DISCORD_API_URL: harness.discord.apiUrl },
      },
    );
    const output = collect(child);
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
    const lines = Object.entries(harness.env).map(([name, value]) => `${name}=${value}`);
    await writeFile(envFile, lines.join('\n'), { mode: 0o600 });
    const child = spawn(join(APP_DIR, 'bin/agent-bridge'), ['t3-sign-in'], {
      env: { ...process.env, AGENT_BRIDGE_ENV_FILE: envFile },
    });
    const output = collect(child);
    child.stdin.end(`${PAIRING_CODE}\n`);

    expect(await once(child, 'exit')).toEqual([0, null]);
    expect(output.text).toContain('Prihlásenie platí do');
    const session = join(harness.dataDir, 't3-session.json');
    expect((await stat(session)).mode & 0o777).toBe(0o600);
    expect(await readFile(session, 'utf8')).toContain('accessToken');
  });
});
