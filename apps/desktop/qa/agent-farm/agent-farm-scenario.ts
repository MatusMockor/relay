import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WriteLedger } from '../agent-work/write-ledger';
import type { AgentWorld } from '../agents/agent-world';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { guardLaunch } from '../guard/guard-launch';
import { GuardedRun } from '../scenarios/guarded-run';
import { decideClearly } from './decision-steps';
import { followEnds } from './end-follow-steps';
import { readEndings } from './ending-steps';
import { connectFarm } from './farm-connect';
import type { FarmContext, FarmStep } from './farm-context';
import { PRIVATE_TEXTS } from './farm-texts';
import { startFarmWorld } from './farm-world';
import { useKeyboard } from './keyboard-steps';
import { postponeForNight, sayNothingFirst, wakeUp, workOvernight } from './morning-steps';
import { giveWorkAnywhere } from './new-task-steps';
import { offerNextWaiting } from './next-waiting-steps';
import { notify } from './notice-steps';
import { keepHiddenActivePace, keepHiddenIdlePace, keepPace } from './pace-steps';
import { readOverview } from './panel-steps';
import { putRunsAside } from './put-aside-steps';
import { keepReadingPlaces } from './reading-place-steps';
import { keepSmallGapsClosed } from './small-gap-steps';
import { returnFast } from './return-steps';
import { readRows } from './row-steps';
import { findOlderWork } from './search-steps';
import { guardSeries } from './series-guard-steps';
import { solveSeries } from './series-steps';
import { showcase } from './showcase-steps';
import { readSilence } from './silence-steps';
import { fixSmallThings } from './small-steps';
import { keepFilesOfThread } from './thread-files-steps';

const NAME = 'agent-farm';

const PARTS: Readonly<Record<string, FarmStep>> = {
  first: sayNothingFirst,
  rows: readRows,
  silence: readSilence,
  endings: readEndings,
  series: solveSeries,
  'series-guards': guardSeries,
  'next-waiting': offerNextWaiting,
  decisions: decideClearly,
  overview: readOverview,
  return: returnFast,
  'reading-place': keepReadingPlaces,
  'small-gap': keepSmallGapsClosed,
  'end-follow': followEnds,
  notices: notify,
  'put-aside': putRunsAside,
  search: findOlderWork,
  'new-work': giveWorkAnywhere,
  'thread-files': keepFilesOfThread,
  keyboard: useKeyboard,
  small: fixSmallThings,
  morning: postponeForNight,
  showcase,
  pace: keepPace,
  'pace-hidden': keepHiddenIdlePace,
  'pace-hidden-active': keepHiddenActivePace,
};

const chosen = (name: string): boolean => {
  const { QA_PARTS: parts } = readQaEnv();
  return parts.length === 0 || parts.includes(name);
};

const assertKnownParts = (): void => {
  const unknown = readQaEnv().QA_PARTS.filter((name) => !Object.hasOwn(PARTS, name));
  assert.deepEqual(unknown, [], `known parts: ${Object.keys(PARTS).join(', ')}`);
};

const firstRun = async (context: FarmContext): Promise<void> => {
  await connectFarm(context);
  for (const [name, check] of Object.entries(PARTS)) {
    if (chosen(name)) {
      await check(context);
    }
  }
};

const runSessions = async (agents: AgentWorld, profileDir: string): Promise<void> => {
  const guarded = await guardLaunch(profileDir, { routes: [], discordPage: DISCORD_PAGE });
  const ledger = new WriteLedger(agents);
  const run = new GuardedRun(NAME, { ...guarded, profileDir });
  await run.start((session) => firstRun({ ...session, agents, ledger }));
  if (chosen('morning')) {
    workOvernight(agents);
    await run.start((session) => wakeUp({ ...session, agents, ledger }));
  }
  ledger.assertNothingNew();
  const secrets = [...agents.secrets, ...agents.hermes.signIn.secrets];
  await run.assertClean({ secrets, texts: PRIVATE_TEXTS });
  run.assertNothingBlocked();
};

export const runAgentFarmScenario = async (): Promise<void> => {
  assertKnownParts();
  const agents = await startFarmWorld();
  const profileDir = await mkdtemp(join(tmpdir(), 'relay-qa-agent-farm-'));
  try {
    await runSessions(agents, profileDir);
  } finally {
    await agents.close();
    if (!readQaEnv().QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
