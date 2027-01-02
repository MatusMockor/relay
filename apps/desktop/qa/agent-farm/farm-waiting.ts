import { randomUUID } from 'node:crypto';
import { AGENT_ID, COMPANY_ID, type T3Stub } from '@relay/agent-overview/testing';
import type { AgentWorld } from '../agents/agent-world';
import type { HermesDesk } from '../agents/hermes/hermes-desk';
import {
  agentComment,
  BOARD,
  deskDocument,
  type DeskInteraction,
  type DeskIssue,
  deskIssue,
  deskRun,
  minutesAgo,
} from '../agents/paperclip/paperclip-issue';
import { ASKED, CONTENTS, IN_ORDER, WAITING } from './farm-texts';

const PROFILE = 'work';
const T3_PROJECT = 'project-1';

const asking = (kind: string, payload: object): DeskInteraction => ({
  id: randomUUID(),
  kind,
  title: null,
  status: 'pending',
  createdByAgentId: AGENT_ID,
  payload: { version: 1, ...payload },
});

const question = (): DeskInteraction =>
  asking('ask_user_questions', {
    questions: [
      {
        id: 'color',
        prompt: ASKED.color,
        selectionMode: 'single',
        options: [
          { id: 'blue', label: ASKED.blue },
          { id: 'green', label: 'Zelená' },
        ],
      },
    ],
  });

const waitingTask = (title: string, minutes: number, more: Partial<DeskIssue>): DeskIssue =>
  deskIssue({
    companyId: COMPANY_ID,
    identifier: `ACM-${String(20 + IN_ORDER.indexOf(title))}`,
    title,
    assigneeAgentId: AGENT_ID,
    createdAt: minutesAgo(minutes + 60),
    updatedAt: minutesAgo(minutes),
    runs: [deskRun(AGENT_ID, 'succeeded', minutes + 5)],
    ...more,
  });

const forReview = { status: 'in_review', assigneeAgentId: null, assigneeUserId: BOARD } as const;

const pricesTask = (): DeskIssue =>
  waitingTask(WAITING.prices, 180, {
    ...forReview,
    description: CONTENTS.assignment,
    comments: [
      ...Array.from({ length: 30 }, (_, index) =>
        agentComment(
          AGENT_ID,
          `Priebežná poznámka číslo ${String(index + 1)}.\n\nDruhý odsek poznámky.`,
          minutesAgo(235 - index),
        ),
      ),
      agentComment(AGENT_ID, CONTENTS.lastWords, minutesAgo(181)),
    ],
    documents: [
      deskDocument(AGENT_ID, {
        key: 'last-year',
        title: CONTENTS.oldReport,
        body: 'Minulý rok.',
        updatedAt: minutesAgo(230),
      }),
      deskDocument(AGENT_ID, {
        key: 'prices',
        title: CONTENTS.report,
        body: `# Cenník\n\n${'Opis služby.\n\n'.repeat(60)}${CONTENTS.reportEnd}`,
        updatedAt: minutesAgo(182),
      }),
    ],
  });

const waitingTasks = (): DeskIssue[] => [
  pricesTask(),
  waitingTask(WAITING.letter, 160, forReview),
  waitingTask(WAITING.colors, 140, { interactions: [question()] }),
  waitingTask(WAITING.news, 120, {
    interactions: [
      asking('request_confirmation', {
        prompt: ASKED.publish,
        acceptLabel: ASKED.publishAccept,
        rejectLabel: ASKED.publishReject,
      }),
    ],
  }),
  waitingTask(WAITING.manual, 100, forReview),
  waitingTask(WAITING.archive, 80, {
    interactions: [
      asking('request_confirmation', { prompt: ASKED.move, rejectRequiresReason: true }),
    ],
  }),
];

const isStocked = ({ title }: { readonly title: string }): boolean => IN_ORDER.includes(title);

const startTalk = (hermes: HermesDesk, title: string, text: string) => {
  const talk = hermes.add({ profile: PROFILE, title, startedAt: Date.now() / 1_000 - 7_200 });
  talk.submit(randomUUID(), text);
  return talk;
};

const secondsAgo = (minutes: number): number => Date.now() / 1_000 - minutes * 60;

const addTalks = (hermes: HermesDesk): void => {
  const cleaning = startTalk(hermes, WAITING.cleaning, CONTENTS.question);
  cleaning.asksPermission(ASKED.command, 'Zmaže staré zálohy.');
  cleaning.lastActiveAt = secondsAgo(60);
  const backup = startTalk(hermes, WAITING.backup, 'Skontroluj nočnú zálohu.');
  backup.asksQuestion(ASKED.backup, [ASKED.daily, 'Týždennú']);
  backup.lastActiveAt = secondsAgo(50);
};

const addThreads = (t3: T3Stub): void => {
  const own = t3.environments.get('env-own');
  const thread = (title: string, minutes: number) => ({
    threadId: `mcp:launch:${randomUUID()}`,
    projectId: T3_PROJECT,
    title,
    status: 'waiting',
    waitingForInput: true,
    updatedAt: minutesAgo(minutes),
  });
  t3.environments.set('env-own', {
    label: 'own',
    status: 'reachable',
    threads: [
      ...(own?.threads ?? []).filter((known) => !isStocked(known)),
      thread(WAITING.version, 40),
      thread(WAITING.testing, 30),
    ],
  });
};

const dropStocked = (items: { readonly title: string }[]): void => {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item !== undefined && isStocked(item)) {
      items.splice(index, 1);
    }
  }
};

export const clearWaiting = ({ paperclip, hermes, t3 }: AgentWorld): void => {
  dropStocked(paperclip.issues);
  dropStocked(hermes.conversations);
  const own = t3.environments.get('env-own');
  t3.environments.set('env-own', {
    label: 'own',
    status: 'reachable',
    threads: (own?.threads ?? []).filter((known) => !isStocked(known)),
  });
};

export const stockWaiting = (agents: AgentWorld): void => {
  clearWaiting(agents);
  agents.paperclip.issues.push(...waitingTasks());
  addTalks(agents.hermes);
  addThreads(agents.t3);
};
