import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type ConsoleWatch, watchConsole } from '../app/console-watch';
import { closeLayers } from '../app/layers';
import { continueWithoutAccount } from '../app/onboarding';
import { continuedBooks } from '../capture/continued-books';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { eventually } from '../greenmail/eventually';
import { GuardClient } from '../guard/guard-client';
import { guardLaunch } from '../guard/guard-launch';
import { type AppSession, scenarioLog, withAppSession } from '../scenarios/app-session';
import { stepRecorder } from '../scenarios/scenario-steps';
import { appLogs, leaksIn, loggedProblems } from '../sources/leak-checks';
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

const NAME = 'discord-launch';
const STEP_TIMEOUT_MS = 10_000;

const firstRun = async (context: DiscordLaunchContext): Promise<void> => {
  await continueWithoutAccount(context.page);
  await context.page.getByRole('button', { name: 'Preskočiť, pridám neskôr' }).click();
  await context.page.locator('#fold').waitFor();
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

const runSessions = async (world: DiscordLaunchWorld, profileDir: string): Promise<void> => {
  const guarded = await guardLaunch(profileDir, { routes: [], discordPage: DISCORD_PAGE });
  const options = {
    args: guarded.args,
    env: {
      ...guarded.env,
      XDG_DATA_HOME: '',
      AGENT_BRIDGE_ENV_FILE: '',
      RELAY_DEV_DISCORD_API_URL: world.discord.apiUrl,
    },
    profileDir,
    openBook: continuedBooks(NAME),
  };
  const watches: ConsoleWatch[] = [];
  const failures: string[] = [];
  const blocked: string[] = [];
  const services: number[] = [];
  const session =
    (run: (context: DiscordLaunchContext) => Promise<void>) => async (app: AppSession) => {
      const guard = new GuardClient(app.app.electron);
      const check = stepRecorder(app, () => closeLayers(app.page));
      app.page.setDefaultTimeout(STEP_TIMEOUT_MS);
      watches.push(watchConsole(app.page));
      try {
        await run({ ...app, world, guard, check });
      } finally {
        services.push(...(await servicesOf(app)));
        failures.push(...check.failures);
        blocked.push(...(await guard.blocked()));
      }
    };
  await withAppSession(NAME, options, session(firstRun));
  await assertStopped(world, services);
  if (failures.length === 0) {
    await withAppSession(NAME, options, session(runAfterRestart));
    await assertStopped(world, services);
  }
  const logs = await appLogs(profileDir);
  const consoleText = watches.flatMap(({ everything }) => everything).join('\n');
  const report = {
    failures,
    leaks: leaksIn([...logs, { name: 'window console', text: consoleText }], {
      secrets: [BOT_TOKEN, PAIRING_CODE],
      texts: ['Prosím, pozri sa na túto chybu.'],
    }),
    consoleProblems: watches.flatMap(({ problems }) => problems),
    logProblems: loggedProblems(logs),
    blockedHosts: [...new Set(blocked)],
  };
  scenarioLog(NAME)(`report ${JSON.stringify(report, null, 2)}`);
  assert.deepEqual([...report.failures, ...report.leaks, ...report.consoleProblems], []);
};

export const runDiscordLaunchScenario = async (): Promise<void> => {
  const profileDir = await mkdtemp(join(tmpdir(), 'relay-qa-discord-launch-'));
  const world = await startDiscordLaunchWorld(join(profileDir, 'home'));
  try {
    await runSessions(world, profileDir);
  } finally {
    await world.close();
    if (!readQaEnv().QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
