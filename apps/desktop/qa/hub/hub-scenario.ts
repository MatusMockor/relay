import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installStubAiCli, type StubAiCli } from '../ai/stub-ai-cli';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { createMailUser, deleteMailUser } from '../greenmail/greenmail-users';
import type { MailUser } from '../greenmail/mail-user';
import { guardLaunch } from '../guard/guard-launch';
import { GuardedRun } from '../scenarios/guarded-run';
import { seedMailbox } from '../seed/mail-seeder';
import { abandonSignIn } from './abandoned-sign-in-steps';
import { connectEverything } from './connect-steps';
import { startEmpty } from './first-run-steps';
import { handOverAndCancel } from './handoff-steps';
import type { HubContext } from './hub-context';
import {
  closeHubWorld,
  DIRECT,
  hubMail,
  type HubWorld,
  MENTION,
  mentionWhileClosed,
  startHubWorld,
} from './hub-world';
import { fileFromNext } from './filing-steps';
import { keepSelection, readEverythingStored, selectFirst } from './first-selection-steps';
import { holdEnterInSearch } from './held-search-steps';
import { HELD_DRAFT, holdEnter } from './held-key-steps';
import { keepWrittenReply } from './kept-reply-steps';
import { openWhatFinished, readMention, showWhatWaits } from './next-steps';
import { afterRestart, leaveOneHidden } from './restart-steps';
import { searchEverywhere, showAgents } from './search-steps';
import { readThread, readThreadMention, readThreadReply } from './thread-steps';
import { hideMailOverReply, keepTypedReply, TYPED_REPLY } from './typed-reply-steps';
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
  readThreadReply,
  holdEnter,
  showAgents,
  searchEverywhere,
  holdEnterInSearch,
  abandonSignIn,
  handOverAndCancel,
  keepWrittenReply,
  fileFromNext,
  keepTypedReply,
  hideMailOverReply,
  hideAndShow,
  leaveOneHidden,
];

const firstRun = async (context: HubContext): Promise<void> => {
  for (const step of FIRST_RUN) {
    await step(context);
  }
};

const runSessions = async (
  world: HubWorld,
  user: MailUser,
  ai: StubAiCli,
  profileDir: string,
): Promise<void> => {
  const guarded = await guardLaunch(profileDir, {
    routes: [{ domain: 'slack.com', port: world.slack.port }],
    discordPage: DISCORD_PAGE,
  });
  const run = new GuardedRun(NAME, {
    ...guarded,
    env: { ...guarded.env, PATH: ai.path },
    profileDir,
  });
  await run.start((session) => firstRun({ ...session, ...world, user }));
  mentionWhileClosed(world.slack);
  const releaseSlack = world.slack.holdAnswers();
  await run.start(async (session) => {
    const context = { ...session, ...world, user };
    await keepSelection(releaseSlack)(context);
    await afterRestart(context);
    await readEverythingStored(context);
  });
  world.agents.paperclip.cards = [];
  const heldT3 = world.agents.t3.holds.hold('/mcp');
  const releaseT3 = (): void => {
    heldT3.release();
  };
  await run.start((session) => selectFirst(releaseT3)({ ...session, ...world, user }));
  await run.assertClean({
    secrets: [...world.slack.secrets, ...world.agents.secrets, user.password],
    texts: [...world.slack.texts(), MENTION, DIRECT, HELD_DRAFT, TYPED_REPLY],
  });
  run.assertNothingBlocked();
};

export const runHubScenario = async (): Promise<void> => {
  const env = readQaEnv();
  const user = await createMailUser(NAME);
  const [world, ai] = await Promise.all([startHubWorld(), installStubAiCli()]);
  const profileDir = await mkdtemp(join(tmpdir(), 'relay-qa-hub-'));
  try {
    await seedMailbox(user, hubMail(user.email));
    await runSessions(world, user, ai, profileDir);
  } finally {
    await Promise.all([closeHubWorld(world), ai.dispose()]);
    if (!env.QA_KEEP_USER) {
      await deleteMailUser(user.email);
    }
    if (!env.QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
