import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentWorld } from '../agents/agent-world';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { guardLaunch } from '../guard/guard-launch';
import { GuardedRun } from '../scenarios/guarded-run';
import { actOnChanged } from './changed-steps';
import { connectAgents } from './connect-steps';
import { findAssignment, findTexts, leaveTexts } from './kept-text-steps';
import { findOldDoubts, leaveOldDoubts } from './old-doubt-steps';
import { openRuns } from './list-steps';
import { giveNewWork } from './new-work-steps';
import { surviveOutages } from './outage-steps';
import { watchHermes } from './passive-steps';
import { talkToHermes } from './talk-steps';
import { decideTasks } from './task-decision-steps';
import { readTasks } from './task-read-steps';
import { replyToTasks } from './task-reply-steps';
import { settleUnsureReplies } from './unsure-reply-steps';
import type { WorkContext, WorkStep } from './work-context';
import { PRIVATE_TEXTS } from './work-texts';
import { startWorkWorld } from './work-world';
import { WriteLedger } from './write-ledger';

const NAME = 'agent-work';

const PARTS: Readonly<Record<string, WorkStep>> = {
  list: openRuns,
  read: readTasks,
  reply: replyToTasks,
  unsure: settleUnsureReplies,
  changed: actOnChanged,
  watch: watchHermes,
  talk: talkToHermes,
  outage: surviveOutages,
  'new-work': giveNewWork,
  decide: decideTasks,
  texts: leaveTexts,
};

const chosen = (name: string): boolean => {
  const { QA_PARTS: parts } = readQaEnv();
  return parts.length === 0 || parts.includes(name);
};

const firstRun = async (context: WorkContext): Promise<void> => {
  await connectAgents(context);
  for (const [name, check] of Object.entries(PARTS)) {
    if (chosen(name)) {
      await check(context);
    }
  }
};

const assertKnownParts = (): void => {
  const unknown = readQaEnv().QA_PARTS.filter((name) => !Object.hasOwn(PARTS, name));
  assert.deepEqual(unknown, [], `known parts: ${Object.keys(PARTS).join(', ')}`);
};

const runSessions = async (agents: AgentWorld, profileDir: string): Promise<void> => {
  const guarded = await guardLaunch(profileDir, { routes: [], discordPage: DISCORD_PAGE });
  const ledger = new WriteLedger(agents);
  const run = new GuardedRun(NAME, { ...guarded, profileDir });
  await run.start((session) => firstRun({ ...session, agents, ledger }));
  if (chosen('texts')) {
    await run.start((session) => findTexts({ ...session, agents, ledger }));
    await run.start(async (session) => {
      await findAssignment({ ...session, agents, ledger });
      await leaveOldDoubts({ ...session, agents, ledger });
    });
    await run.start((session) => findOldDoubts({ ...session, agents, ledger }));
  }
  ledger.assertNothingNew();
  const secrets = [...agents.secrets, ...agents.hermes.signIn.secrets];
  await run.assertClean({ secrets, texts: PRIVATE_TEXTS });
  run.assertNothingBlocked();
};

export const runAgentWorkScenario = async (): Promise<void> => {
  assertKnownParts();
  const agents = await startWorkWorld();
  const profileDir = await mkdtemp(join(tmpdir(), 'relay-qa-agent-work-'));
  try {
    await runSessions(agents, profileDir);
  } finally {
    await agents.close();
    if (!readQaEnv().QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
