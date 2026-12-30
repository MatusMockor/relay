import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TerminalSetup } from '../../src/setup';
import { temporaryDirectory } from '../support/temporary-directory';

const TOKEN = 'fake.discord-token_value';

const homeWith = async (lines: readonly string[]): Promise<string> => {
  const home = await temporaryDirectory();
  const folder = join(home, '.config', 'agent-bridge');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(join(folder, 'discord-token'), TOKEN, { mode: 0o600 });
  await writeFile(join(folder, 'env'), `${lines.join('\n')}\n`, { mode: 0o600 });
  return home;
};

describe('a setup made in the terminal', () => {
  it('is missing in an empty home, where the usual data folder still counts', async () => {
    const home = await temporaryDirectory();
    const setup = new TerminalSetup({ HOME: home, DISCORD_BOT_TOKEN: 'ignored' });

    expect(await setup.exists()).toBe(false);
    expect(await setup.dataDir()).toBe(join(home, '.local', 'share', 'agent-bridge'));
  });

  it('is read from its own files and never from the environment of Relay', async () => {
    const home = await homeWith([
      'DISCORD_APPLICATION_ID=100000000000000001',
      'DISCORD_OWNER_ID=100000000000000002',
      'AGENT_BRIDGE_DATA_DIR=/srv/bridge-data',
    ]);
    await writeFile(
      join(home, '.config', 'agent-bridge', 'env'),
      `DISCORD_BOT_TOKEN_FILE=${join(home, '.config', 'agent-bridge', 'discord-token')}\n`,
      { flag: 'a' },
    );
    const setup = new TerminalSetup({ HOME: home, DISCORD_OWNER_ID: '100000000000000009' });

    expect(await setup.exists()).toBe(true);
    expect(await setup.dataDir()).toBe('/srv/bridge-data');
    expect(await setup.load()).toMatchObject({
      applicationId: '100000000000000001',
      ownerId: '100000000000000002',
      botToken: TOKEN,
      dataDir: '/srv/bridge-data',
    });
  });

  it('is found without opening its file', async () => {
    const home = await homeWith(['DISCORD_OWNER_ID=100000000000000002']);
    await chmod(join(home, '.config', 'agent-bridge', 'env'), 0o000);

    expect(await new TerminalSetup({ HOME: home }).exists()).toBe(true);
  });

  it('follows the folder for data and refuses settings that others can read', async () => {
    const home = await homeWith(['DISCORD_OWNER_ID=100000000000000002']);
    const setup = new TerminalSetup({ HOME: home, XDG_DATA_HOME: '/srv/data' });

    expect(await setup.dataDir()).toBe('/srv/data/agent-bridge');
    await chmod(join(home, '.config', 'agent-bridge', 'env'), 0o644);
    await expect(setup.load()).rejects.toThrow();
  });
});
