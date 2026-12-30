import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type AgentWorld, startAgentWorld } from '../agents/agent-world';
import { type ConsoleWatch, watchConsole } from '../app/console-watch';
import { waitForInbox } from '../app/inbox';
import { closeLayers, openLayers } from '../app/layers';
import { continuedBooks } from '../capture/continued-books';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { createMailUser, deleteMailUser } from '../greenmail/greenmail-users';
import type { MailUser } from '../greenmail/mail-user';
import { GuardClient } from '../guard/guard-client';
import { guardLaunch } from '../guard/guard-launch';
import { type AppSession, scenarioLog, withAppSession } from '../scenarios/app-session';
import { onboardGreenMail } from '../scenarios/onboard';
import { stepRecorder } from '../scenarios/scenario-steps';
import { seedMailbox } from '../seed/mail-seeder';
import { smallInbox } from '../seed/small-inbox';
import { type SlackWorld, startSlackWorld } from '../slack/slack-world';
import { checkAgentOverview } from './agent-steps';
import { checkDiscord } from './discord-steps';
import { enableFeatures } from './feature-steps';
import { checkLauncher } from './launcher-steps';
import { appLogs, leaksIn, loggedProblems } from './leak-checks';
import { surviveOutage } from './outage-steps';
import { changeOwnMessage } from './own-message-steps';
import { afterRestart } from './restart-steps';
import { connectWorkspaces } from './slack-connect-steps';
import { searchMessages } from './search-steps';
import { DRAFT_TEXTS, leaveDraft, mentionMember } from './slack-draft-steps';
import { checkThread, readConversations, receiveLive, writeMessages } from './slack-steps';
import type { SourcesContext } from './sources-context';
import { checkUnifiedList } from './unified-steps';

const NAME = 'sources';
const THREADS = 12;
const STEP_TIMEOUT_MS = 10_000;

interface World {
  readonly user: MailUser;
  readonly slack: SlackWorld;
  readonly agents: AgentWorld;
  readonly profileDir: string;
}

type Part = (context: SourcesContext) => Promise<void>;

const PARTS: Readonly<Record<string, Part>> = {
  read: readConversations,
  thread: checkThread,
  write: writeMessages,
  own: changeOwnMessage,
  mention: mentionMember,
  live: receiveLive,
  outage: surviveOutage,
  unified: checkUnifiedList,
  search: searchMessages,
  agents: checkAgentOverview,
  launcher: checkLauncher,
  discord: checkDiscord,
};

const runPart = async (context: SourcesContext, name: string, check: Part): Promise<void> => {
  const { QA_PARTS: chosen } = readQaEnv();
  if (chosen.length > 0 && !chosen.includes(name)) {
    return;
  }
  await check(context);
  await context.check.attempt(`the window is free after the ${name} part`, async () => {
    assert.equal(await openLayers(context.page), 0);
  });
};

const firstRun = async (context: SourcesContext): Promise<void> => {
  await onboardGreenMail({ ...context, seeded: smallInbox(context.user.email) }, THREADS);
  await enableFeatures(context);
  await connectWorkspaces(context);
  for (const [name, check] of Object.entries(PARTS)) {
    await runPart(context, name, check);
  }
  await runPart(context, 'restart', leaveDraft);
};

const secondRun = async (context: SourcesContext): Promise<void> => {
  await waitForInbox(context.page, 1);
  await runPart(context, 'restart', afterRestart);
};

const runSessions = async (world: World): Promise<void> => {
  const { profileDir, ...parts } = world;
  const guarded = await guardLaunch(profileDir, {
    routes: [{ domain: 'slack.com', port: world.slack.port }],
    discordPage: DISCORD_PAGE,
  });
  const options = { ...guarded, profileDir, openBook: continuedBooks(NAME) };
  const watches: ConsoleWatch[] = [];
  const failures: string[] = [];
  const blocked: string[] = [];
  const session = (run: (context: SourcesContext) => Promise<void>) => async (app: AppSession) => {
    const guard = new GuardClient(app.app.electron);
    const check = stepRecorder(app, () => closeLayers(app.page));
    app.page.setDefaultTimeout(STEP_TIMEOUT_MS);
    watches.push(watchConsole(app.page));
    try {
      await run({ ...app, ...parts, guard, check });
    } finally {
      failures.push(...check.failures);
      blocked.push(...(await guard.blocked()));
    }
  };
  await withAppSession(NAME, options, session(firstRun));
  await withAppSession(NAME, options, session(secondRun));
  const logs = await appLogs(profileDir);
  const consoleLog = {
    name: 'window console',
    text: watches.flatMap(({ everything }) => everything).join('\n'),
  };
  const forbidden = {
    secrets: [...world.slack.secrets, ...world.agents.secrets],
    texts: [...world.slack.texts(), ...DRAFT_TEXTS],
  };
  const report = {
    failures,
    leaks: leaksIn([...logs, consoleLog], forbidden),
    consoleProblems: watches.flatMap(({ problems }) => problems),
    logProblems: loggedProblems(logs),
    blockedHosts: [...new Set(blocked)],
  };
  scenarioLog(NAME)(`report ${JSON.stringify(report, null, 2)}`);
  assert.deepEqual([...report.failures, ...report.leaks, ...report.consoleProblems], []);
};

export const runSourcesScenario = async (): Promise<void> => {
  const env = readQaEnv();
  const user = await createMailUser(NAME);
  const [slack, agents] = await Promise.all([startSlackWorld(), startAgentWorld()]);
  const profileDir = await mkdtemp(join(tmpdir(), 'relay-qa-sources-'));
  try {
    await seedMailbox(user, smallInbox(user.email));
    await runSessions({ user, slack, agents, profileDir });
  } finally {
    await Promise.all([slack.close(), agents.close()]);
    if (!env.QA_KEEP_USER) {
      await deleteMailUser(user.email);
    }
    if (!env.QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
