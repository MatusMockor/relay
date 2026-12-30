import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startOnSources } from '../app/app-generation';
import { readQaEnv } from '../config/qa-env';
import { continuedBooks } from '../capture/continued-books';
import { DISCORD_PAGE } from '../discord/discord-page';
import { eventually } from '../greenmail/eventually';
import { guardLaunch } from '../guard/guard-launch';
import { GuardedRun } from '../scenarios/guarded-run';
import {
  BOT_TOKEN,
  type DiscordLaunchContext,
  type DiscordLaunchWorld,
  PAIRING_CODE,
  startDiscordLaunchWorld,
} from './discord-launch-world';
import { isService, servicesOf } from './service-children';
import { runAfterRestart, runService } from './service-steps';
import { setUp } from './setup-steps';
import { keepTakenChecks, takeOverTerminal } from './takeover-steps';

const NAME = 'discord-launch';
const openBook = continuedBooks(NAME);

const firstRun = async (context: DiscordLaunchContext): Promise<void> => {
  await startOnSources(context.page);
  if (await setUp(context)) {
    await runService(context);
  }
};

const stillRunning = async (services: readonly number[]): Promise<number[]> => {
  const running = await Promise.all(services.map(isService));
  return services.filter((_service, index) => running[index]);
};

const assertStopped = async (
  world: DiscordLaunchWorld,
  services: readonly number[],
): Promise<void> => {
  const left = await eventually(
    () => stillRunning(services),
    (running) => running.length === 0,
  );
  assert.deepEqual(left, [], 'no service is left after Relay quits');
  assert.equal(world.discord.openSockets, 0);
};

type Steps = (context: DiscordLaunchContext) => Promise<void>;

const runSessions = async (
  world: DiscordLaunchWorld,
  profileDir: string,
  [first, second]: readonly [Steps, Steps],
): Promise<void> => {
  const guarded = await guardLaunch(profileDir, { routes: [], discordPage: DISCORD_PAGE });
  const run = new GuardedRun(NAME, {
    openBook,
    args: guarded.args,
    env: {
      ...guarded.env,
      XDG_DATA_HOME: '',
      AGENT_BRIDGE_ENV_FILE: '',
      RELAY_DEV_DISCORD_API_URL: world.discord.apiUrl,
    },
    profileDir,
  });
  const services: number[] = [];
  const start = async (steps: Steps): Promise<void> => {
    await run.start(async (session) => {
      try {
        await steps({ ...session, world });
      } finally {
        services.push(...(await servicesOf(session)));
      }
    });
    await assertStopped(world, services);
  };
  await start(first);
  if (run.failures.length === 0) {
    await start(second);
  }
  await run.assertClean({
    secrets: [BOT_TOKEN, PAIRING_CODE],
    texts: ['Prosím, pozri sa na túto chybu.'],
  });
};

const PROFILES: Readonly<Record<string, readonly [Steps, Steps]>> = {
  entered: [firstRun, runAfterRestart],
  terminal: [takeOverTerminal, keepTakenChecks],
};

const runProfile = async (profileDir: string, steps: readonly [Steps, Steps]): Promise<void> => {
  await mkdir(profileDir, { recursive: true });
  const world = await startDiscordLaunchWorld(join(profileDir, 'home'));
  try {
    await runSessions(world, profileDir, steps);
  } finally {
    await world.close();
  }
};

export const runDiscordLaunchScenario = async (): Promise<void> => {
  const directory = await mkdtemp(join(tmpdir(), 'relay-qa-discord-launch-'));
  try {
    for (const [name, steps] of Object.entries(PROFILES)) {
      await runProfile(join(directory, name), steps);
    }
  } finally {
    if (!readQaEnv().QA_KEEP_PROFILE) {
      await rm(directory, { recursive: true, force: true });
    }
  }
};
