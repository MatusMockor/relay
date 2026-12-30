import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { createMailUser, deleteMailUser } from '../greenmail/greenmail-users';
import type { MailUser } from '../greenmail/mail-user';
import { guardLaunch } from '../guard/guard-launch';
import { GuardedRun } from '../scenarios/guarded-run';
import { seedMailbox } from '../seed/mail-seeder';
import { connectEverything } from './connect-steps';
import { startEmpty } from './first-run-steps';
import { handOverAndCancel } from './handoff-steps';
import type { HubContext } from './hub-context';
import { closeHubWorld, DIRECT, hubMail, type HubWorld, MENTION, startHubWorld } from './hub-world';
import { openWhatFinished, readMention, showWhatWaits } from './next-steps';
import { afterRestart, leaveOneHidden } from './restart-steps';
import { searchEverywhere, showAgents } from './search-steps';
import { readThread, readThreadMention } from './thread-steps';
import { hideAndShow } from './visibility-steps';

const NAME = 'hub';

const FIRST_RUN: readonly ((context: HubContext) => Promise<void>)[] = [
  startEmpty,
  connectEverything,
  showWhatWaits,
  openWhatFinished,
  readMention,
  readThread,
  readThreadMention,
  showAgents,
  searchEverywhere,
  handOverAndCancel,
  hideAndShow,
  leaveOneHidden,
];

const firstRun = async (context: HubContext): Promise<void> => {
  for (const step of FIRST_RUN) {
    await step(context);
  }
};

const runSessions = async (world: HubWorld, user: MailUser, profileDir: string): Promise<void> => {
  const guarded = await guardLaunch(profileDir, {
    routes: [{ domain: 'slack.com', port: world.slack.port }],
    discordPage: DISCORD_PAGE,
  });
  const run = new GuardedRun(NAME, { ...guarded, profileDir });
  await run.start((session) => firstRun({ ...session, ...world, user }));
  await run.start((session) => afterRestart({ ...session, ...world, user }));
  await run.assertClean({
    secrets: [...world.slack.secrets, ...world.agents.secrets, user.password],
    texts: [...world.slack.texts(), MENTION, DIRECT],
  });
  run.assertNothingBlocked();
};

export const runHubScenario = async (): Promise<void> => {
  const env = readQaEnv();
  const user = await createMailUser(NAME);
  const world = await startHubWorld();
  const profileDir = await mkdtemp(join(tmpdir(), 'relay-qa-hub-'));
  try {
    await seedMailbox(user, hubMail(user.email));
    await runSessions(world, user, profileDir);
  } finally {
    await closeHubWorld(world);
    if (!env.QA_KEEP_USER) {
      await deleteMailUser(user.email);
    }
    if (!env.QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
