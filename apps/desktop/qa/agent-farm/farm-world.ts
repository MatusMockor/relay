import { randomUUID } from 'node:crypto';
import { AGENT_ID, COMPANY_ID } from '@relay/agent-overview/testing';
import { type AgentWorld, startAgentWorld } from '../agents/agent-world';
import {
  deskDocument,
  type DeskIssue,
  deskIssue,
  type DeskRun,
  deskRun,
  minutesAgo,
  silentFor,
  type SilenceLevel,
} from '../agents/paperclip/paperclip-issue';
import { ENDED, FAILED, OLDER, WORKING } from './farm-texts';
import { stockWaiting } from './farm-waiting';

const DAY = 24 * 60;
const LONG_AGO = 40 * DAY;

export const TEAM = {
  designer: { id: randomUUID(), name: 'Nela', role: 'designer', status: 'idle' },
  paused: { id: randomUUID(), name: 'Oskar', role: 'engineer', status: 'paused' },
  leaving: { id: randomUUID(), name: 'Viktor', role: 'researcher', status: 'idle' },
} as const;

const CROWD = 24;

let code = 40;

const task = (title: string, more: Partial<DeskIssue>): DeskIssue => {
  code += 1;
  return deskIssue({
    companyId: COMPANY_ID,
    identifier: `ACM-${String(code)}`,
    title,
    assigneeAgentId: AGENT_ID,
    ...more,
  });
};

const silentRun = (level: SilenceLevel, silent: number, attempt: number): DeskRun => ({
  ...deskRun(AGENT_ID, 'running', silent + 30),
  continuationAttempt: attempt,
  outputSilence: silentFor(level, silent),
});

const workingTasks = (): DeskIssue[] => [
  task(WORKING.healthy, { status: 'in_progress', runs: [silentRun('ok', 1, 1)] }),
  task(WORKING.suspicious, { status: 'in_progress', runs: [silentRun('suspicious', 8, 1)] }),
  task(WORKING.snoozed, { status: 'in_progress', runs: [silentRun('snoozed', 25, 1)] }),
  task(WORKING.critical, { status: 'in_progress', runs: [silentRun('critical', 18, 3)] }),
  task(WORKING.two, {
    status: 'in_progress',
    runs: [deskRun(AGENT_ID, 'running', 4), deskRun(TEAM.designer.id, 'running', 3)],
  }),
];

const endedTasks = (): DeskIssue[] => [
  task(ENDED.finished, { status: 'done', runs: [deskRun(AGENT_ID, 'succeeded', 70)] }),
  task(ENDED.cancelled, { status: 'todo', runs: [deskRun(AGENT_ID, 'cancelled', 75)] }),
  task(ENDED.interrupted, { status: 'todo', runs: [deskRun(AGENT_ID, 'interrupted', 80)] }),
];

const failedTasks = (): DeskIssue[] => [
  task(FAILED.timedOut, {
    status: 'in_progress',
    runs: [{ ...deskRun(AGENT_ID, 'timed_out', 95), error: 'Timed out after 3600s' }],
  }),
  task(FAILED.reassigned, {
    status: 'in_progress',
    assigneeAgentId: TEAM.designer.id,
    runs: [{ ...deskRun(AGENT_ID, 'failed', 110), error: 'Process exited with code 1' }],
  }),
];

const olderTasks = (): DeskIssue[] => [
  task(OLDER.task, {
    identifier: OLDER.code,
    status: 'done',
    createdAt: minutesAgo(LONG_AGO),
    runs: [deskRun(AGENT_ID, 'succeeded', LONG_AGO)],
    documents: [
      deskDocument(AGENT_ID, {
        key: 'terms',
        title: OLDER.document,
        body: 'Podmienky platia do konca roka.',
        updatedAt: minutesAgo(LONG_AGO),
      }),
    ],
  }),
  ...Array.from({ length: OLDER.manyCount }, (_, index) =>
    task(`${OLDER.many} ${String(index + 1)}`, {
      identifier: `ACM-${String(1_000 + index)}`,
      status: 'done',
      createdAt: minutesAgo(LONG_AGO + index),
    }),
  ),
];

const seedTeam = ({ paperclip }: AgentWorld): void => {
  paperclip.companies[0]?.agents.push(
    ...Object.values(TEAM).map((agent) => ({ ...agent })),
    ...Array.from({ length: CROWD }, (_, index) => ({
      id: randomUUID(),
      name: `Pomocník ${String(index + 1)}`,
      role: 'general',
      status: 'idle' as const,
    })),
  );
};

const seedTalks = ({ hermes }: AgentWorld): void => {
  hermes.conversations.splice(0);
  const at = (minutes: number) => Date.now() / 1_000 - minutes * 60;
  const idle = hermes.add({ profile: 'work', title: ENDED.idle, startedAt: at(120) });
  idle.say('user', 'Ako často sa robí záloha?');
  idle.say('assistant', 'Záloha sa robí každú noc.');
  idle.lastActiveAt = at(85);
  const failed = hermes.add({ profile: 'work', title: ENDED.hermesFailed, startedAt: at(130) });
  failed.submit(randomUUID(), 'Zhrň poradu.');
  failed.completes('error');
  failed.lastActiveAt = at(90);
  const old = hermes.add({
    profile: 'work',
    title: OLDER.talk,
    startedAt: at(LONG_AGO),
    isLive: false,
  });
  old.say('user', 'Kto nám dodáva papier?');
  old.say('assistant', 'Papier dodávajú dve firmy.');
  old.lastActiveAt = at(LONG_AGO);
};

const seedThreads = ({ t3 }: AgentWorld): void => {
  t3.environments.set('env-own', {
    label: 'own',
    status: 'reachable',
    threads: [
      {
        threadId: 'mcp:launch:cancelled',
        projectId: 'project-1',
        title: ENDED.t3Cancelled,
        status: 'cancelled',
        updatedAt: minutesAgo(88),
      },
    ],
  });
};

export const startFarmWorld = async (): Promise<AgentWorld> => {
  const world = await startAgentWorld();
  world.paperclip.cards = [];
  world.paperclip.issues.splice(0);
  seedTeam(world);
  seedTalks(world);
  seedThreads(world);
  world.paperclip.issues.push(
    ...workingTasks(),
    ...endedTasks(),
    ...failedTasks(),
    ...olderTasks(),
  );
  stockWaiting(world);
  return world;
};
