import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { encodeServiceCommand } from '@relay/discord-bridge';
import { APPLICATION_ID, OWNER_ID } from '@relay/discord-bridge/testing';
import { expect, it, vi } from 'vitest';
import {
  DISCORD_MIGRATIONS,
  DISCORD_TOKEN,
  isAlive,
  nodeServiceCommand,
  startFakeDiscord,
} from './support/discord-service';
import { createTempDir } from './support/temp-dir';

const PARENT = `
const { spawn } = require('node:child_process');
const [command, args, line] = JSON.parse(process.env.PLAN);
const child = spawn(command, args, { stdio: ['pipe', 'ignore', 'ignore'] });
child.stdin.write(line);
process.stdout.write(String(child.pid));
setInterval(() => undefined, 1000);
`;

it('leaves no orphan when Relay is killed', async () => {
  const dir = await createTempDir();
  const discord = await startFakeDiscord();
  const { command, args } = nodeServiceCommand();
  const line = encodeServiceCommand({
    type: 'start',
    settings: {
      applicationId: APPLICATION_ID,
      ownerId: OWNER_ID,
      botToken: DISCORD_TOKEN,
      t3McpUrl: 'http://127.0.0.1:1/mcp',
      dataDir: dir.file('own'),
      sharedDir: dir.file('shared'),
      migrationsFolder: DISCORD_MIGRATIONS,
      replyStyle: null,
      discordApiUrl: discord.apiUrl,
    },
    t3Session: null,
  });
  const parent = spawn(process.execPath, ['-e', PARENT], {
    env: { ...process.env, PLAN: JSON.stringify([command, args, line]) },
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const [pid] = (await once(parent.stdout, 'data')) as [Buffer];
  await vi.waitFor(() => {
    expect(discord.identifies).toBe(1);
  }, 15_000);
  parent.kill('SIGKILL');

  await vi.waitFor(() => {
    expect(isAlive(Number(pid.toString()))).toBe(false);
  }, 15_000);
  await discord.close();
  await dir.remove();
});
