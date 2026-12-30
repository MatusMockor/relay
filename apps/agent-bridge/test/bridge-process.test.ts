import { once } from 'node:events';
import { chmod, readFile, realpath, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { OWNER_ID } from '@relay/discord-bridge/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BridgeSurroundings } from './support/bridge-process';
import { CliHarness, PAIRING_CODE } from './support/cli-harness';
import type { FolderState } from './support/folder-state';

let surroundings: BridgeSurroundings;
let untouched: FolderState;

beforeAll(async () => {
  surroundings = await BridgeSurroundings.create();
  untouched = await surroundings.state();
});

afterEach(async () => {
  expect(await surroundings.state(), 'written outside the data directory').toEqual(untouched);
});

afterAll(() => surroundings.remove());

const environmentOf = async (harness: CliHarness): Promise<Record<string, string>> => ({
  ...harness.env,
  AGENT_BRIDGE_DATA_DIR: await realpath(harness.dataDir),
});

const launch = async (
  envFile: string,
  env: Readonly<Record<string, string>> = {},
): Promise<{ exit: unknown[]; text: string }> => {
  const { child, output } = surroundings.spawn({
    command: surroundings.launcher,
    args: ['register-commands'],
    env: { ...env, AGENT_BRIDGE_ENV_FILE: envFile },
  });
  return { exit: await once(child, 'exit'), text: output.text };
};

const invalidSettings = 'DISCORD_OWNER_ID=me\nHTTP_PROXY=x\nNODE_OPTIONS=--not-an-option\n';

describe('the settings file of the launcher', () => {
  it('is read when only its owner has access', async () => {
    const harness = await CliHarness.start();
    const envFile = join(harness.dataDir, 'env');
    await writeFile(envFile, invalidSettings, { mode: 0o600 });
    const { exit, text } = await launch(envFile);

    expect(exit).toEqual([78, null]);
    expect(text).toContain('- DISCORD_OWNER_ID: musí byť ID z Discordu');
  });

  it('does not override a value of the process', async () => {
    const harness = await CliHarness.start();
    const envFile = join(harness.dataDir, 'env');
    await writeFile(envFile, invalidSettings, { mode: 0o600 });
    const { text } = await launch(envFile, { DISCORD_OWNER_ID: OWNER_ID });

    expect(text).toContain('- DISCORD_APPLICATION_ID: chýba hodnota');
    expect(text).not.toContain('- DISCORD_OWNER_ID');
  });

  it.each([0o640, 0o604, 0o620])('is refused with mode %o', async (mode) => {
    const harness = await CliHarness.start();
    const envFile = join(harness.dataDir, 'env');
    await writeFile(envFile, invalidSettings);
    await chmod(envFile, mode);
    const { exit, text } = await launch(envFile);

    expect(exit).toEqual([78, null]);
    expect(text).toContain(`chmod 600 "${envFile}"`);
    expect(text).not.toContain('DISCORD_OWNER_ID');
  });

  it('is refused when it is a link, a directory or missing', async () => {
    const harness = await CliHarness.start();
    const target = join(harness.dataDir, 'target');
    const link = join(harness.dataDir, 'link');
    await writeFile(target, invalidSettings, { mode: 0o600 });
    await symlink(target, link);

    const [linked, directory, missing] = await Promise.all([
      launch(link),
      launch(harness.dataDir),
      launch(join(harness.dataDir, 'missing')),
    ]);

    expect([linked.exit, directory.exit, missing.exit]).toEqual([
      [78, null],
      [78, null],
      [78, null],
    ]);
    expect(linked.text).toContain('je symbolický odkaz');
    expect(directory.text).toContain('nie je obyčajný súbor');
    expect(missing.text).toContain('Chýba súbor s nastavením');
  });

  it.skipIf(process.getuid?.() === 0)('is refused when it belongs to someone else', async () => {
    const { exit, text } = await launch('/etc/hosts');

    expect(exit).toEqual([78, null]);
    expect(text).toContain('nepatrí používateľovi');
  });
});

describe('the setup through the launcher', () => {
  it('needs no settings file and stops at a missing token file', async () => {
    const harness = await CliHarness.start();
    const { child, output } = surroundings.spawn({
      command: surroundings.launcher,
      args: ['setup', '--token-file', join(harness.dataDir, 'missing'), '--yes'],
      env: { AGENT_BRIDGE_ENV_FILE: join(harness.dataDir, 'config', 'env') },
    });

    expect(await once(child, 'exit')).toEqual([78, null]);
    expect(output.text).toContain('--token-file: súbor');
    expect(output.text).toContain('nastavenie ostalo bez zmeny');
  });
});

describe('agent-bridge as a real process that writes only to its data directory', () => {
  it.each(['SIGTERM', 'SIGINT'] as const)('starts and stops cleanly after %s', async (signal) => {
    const harness = await CliHarness.start();
    await harness.signIn();
    const { child, output } = surroundings.spawn({
      command: process.execPath,
      args: ['--import', 'tsx', 'test/support/start-bridge-process.ts'],
      env: {
        ...(await environmentOf(harness)),
        FAKE_DISCORD_API_URL: harness.discord.apiUrl,
        TSX_DISABLE_CACHE: '1',
      },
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
    const { child, output } = surroundings.spawn({
      command: surroundings.launcher,
      args: ['t3-sign-in'],
      env: { AGENT_BRIDGE_ENV_FILE: envFile },
    });
    child.stdin?.end(`${PAIRING_CODE}\n`);

    expect(await once(child, 'exit'), output.text).toEqual([0, null]);
    expect(output.text).toContain('Prihlásenie platí do');
    const session = join(harness.dataDir, 't3-session.json');
    expect((await stat(session)).mode & 0o777).toBe(0o600);
    expect(await readFile(session, 'utf8')).toContain('accessToken');
  });
});
