import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FakeDiscord } from '@relay/discord-bridge/testing';
import type { ServiceCommandLine } from '../../../src/main/discord-launch/process/service-command-line';

const TSX = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
const BRIDGE_PACKAGE = resolve(import.meta.dirname, '../../../../../packages/discord-bridge');

export const DISCORD_MIGRATIONS = join(BRIDGE_PACKAGE, 'drizzle');
export const SERVICE_ENTRY = join(BRIDGE_PACKAGE, 'src/service/main.ts');
export const DISCORD_TOKEN = 'fake.relay-bot-token_value';

export const nodeServiceCommand = (): ServiceCommandLine => ({
  command: process.execPath,
  args: ['--import', TSX, SERVICE_ENTRY],
  env: { TSX_DISABLE_CACHE: '1' },
});

export const startFakeDiscord = async (): Promise<FakeDiscord> => {
  const discord = new FakeDiscord();
  await discord.listen();
  return discord;
};

export const isAlive = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
