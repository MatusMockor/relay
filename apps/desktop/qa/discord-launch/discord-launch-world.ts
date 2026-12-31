import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { APPLICATION_ID, applicationResponse, FakeDiscord } from '@relay/discord-bridge/testing';
import type { GuardClient } from '../guard/guard-client';
import type { AppSession } from '../scenarios/app-session';
import type { StepRecorder } from '../scenarios/scenario-steps';

export const BOT_TOKEN = 'qa.discord-bot-token_value';
export const PAIRING_CODE = 'PAIR-1234';

export interface DiscordLaunchWorld {
  readonly discord: FakeDiscord;
  readonly t3: FakeT3Server;
  readonly home: string;
  describeApplication(overrides?: Readonly<Record<string, unknown>>): void;
  close(): Promise<void>;
}

export interface DiscordLaunchContext extends AppSession {
  readonly world: DiscordLaunchWorld;
  readonly guard: GuardClient;
  readonly check: StepRecorder;
}

export const startDiscordLaunchWorld = async (home: string): Promise<DiscordLaunchWorld> => {
  const discord = new FakeDiscord();
  const [t3] = await Promise.all([FakeT3Server.start(), discord.listen()]);
  t3.addPairingCode(PAIRING_CODE);
  const describeApplication = (overrides: Readonly<Record<string, unknown>> = {}): void => {
    discord.override = ({ path }) =>
      path === '/applications/@me' ? { status: 200, body: applicationResponse(overrides) } : null;
  };
  describeApplication();
  return {
    discord,
    t3,
    home,
    describeApplication,
    close: async () => {
      await Promise.all([discord.close(), t3.stop()]);
    },
  };
};

export const terminalDataDir = (home: string): string =>
  join(home, '.local', 'share', 'agent-bridge');

export const writeTerminalSetup = async (home: string, ownerId: string): Promise<void> => {
  const folder = join(home, '.config', 'agent-bridge');
  const tokenFile = join(folder, 'discord-token');
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(tokenFile, BOT_TOKEN, { mode: 0o600 });
  await writeFile(
    join(folder, 'env'),
    [
      `DISCORD_APPLICATION_ID=${APPLICATION_ID}`,
      `DISCORD_OWNER_ID=${ownerId}`,
      `DISCORD_BOT_TOKEN_FILE=${tokenFile}`,
      `AGENT_BRIDGE_DATA_DIR=${terminalDataDir(home)}`,
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
};
