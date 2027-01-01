import { randomUUID } from 'node:crypto';
import { AGENT_ID, COMPANY_ID } from '@relay/agent-overview/testing';
import { type AgentWorld, startAgentWorld } from '../agents/agent-world';
import {
  agentComment,
  BOARD,
  type DeskIssue,
  deskDocument,
  deskIssue,
  deskRun,
  minutesAgo,
} from '../agents/paperclip/paperclip-issue';
import { ASKED, REVIEW, TALKS, TASKS } from './work-texts';

export const PAUSED_AGENT = { id: randomUUID(), name: 'Nela' } as const;
export const READY_AGENT = { id: AGENT_ID, name: 'Robin' } as const;
export const PROFILE = { id: 'work', label: 'Práca' } as const;
export const COMPANY = 'Acme Demo';

const LONG_TALK = 260;
const PARAGRAPHS = 40;

const comparison = [
  '# Porovnanie',
  'Krátky úvod k porovnaniu.',
  ...Array.from(
    { length: PARAGRAPHS },
    (_, index) => `## Časť ${String(index + 1)}\n\nPodrobný opis časti ${String(index + 1)}.`,
  ),
  REVIEW.deep,
].join('\n\n');

const reviewComment = [
  `**${REVIEW.comment}**`,
  '| Nástroj | Cena |\n| --- | --- |\n| Prvý | 10 |\n| Druhý | 8 |',
  `Súvisí s [${REVIEW.linked}](/ACM/issues/${REVIEW.linked}).`,
  `<b data-raw="yes">${REVIEW.raw}</b>`,
  '![obrázok](https://images.example.test/graf.png)',
].join('\n\n');

const seedTask = (issue: Pick<DeskIssue, 'identifier' | 'title'> & Partial<DeskIssue>): DeskIssue =>
  deskIssue({
    companyId: COMPANY_ID,
    assigneeAgentId: AGENT_ID,
    runs: [deskRun(AGENT_ID, 'succeeded', 20)],
    ...issue,
  });

const waitingForOwner = { status: 'in_review', assigneeAgentId: null, assigneeUserId: BOARD };

const seedTasks = ({ paperclip }: AgentWorld): void => {
  paperclip.companies[0]?.agents.push({ ...PAUSED_AGENT, status: 'paused' });
  paperclip.issues.push(
    seedTask({
      identifier: 'ACM-2',
      title: TASKS.review,
      description: REVIEW.assignment,
      priority: 'high',
      ...waitingForOwner,
      comments: [agentComment(AGENT_ID, reviewComment, minutesAgo(10))],
      documents: [
        deskDocument(AGENT_ID, {
          key: 'report',
          title: REVIEW.document,
          body: comparison,
          updatedAt: minutesAgo(11),
        }),
      ],
    }),
    seedTask({ identifier: 'ACM-7', title: TASKS.reply, ...waitingForOwner }),
    seedTask({ identifier: 'ACM-3', title: TASKS.approve, ...waitingForOwner }),
    seedTask({
      identifier: 'ACM-8',
      title: TASKS.confirm,
      interactions: [
        {
          id: randomUUID(),
          kind: 'request_confirmation',
          title: null,
          status: 'pending',
          payload: {
            version: 1,
            prompt: ASKED.confirm,
            acceptLabel: 'Zamietnuť',
            rejectLabel: 'Povoliť raz',
          },
        },
      ],
    }),
    seedTask({
      identifier: 'ACM-9',
      title: TASKS.stopped,
      status: 'in_progress',
      runs: [deskRun(AGENT_ID, 'running', 3)],
    }),
    seedTask({ identifier: 'ACM-10', title: TASKS.closed }),
    seedTask({ identifier: 'ACM-11', title: TASKS.withdrawn, ...waitingForOwner }),
    seedTask({
      identifier: 'ACM-4',
      title: TASKS.paused,
      assigneeAgentId: PAUSED_AGENT.id,
      runs: [deskRun(PAUSED_AGENT.id, 'succeeded', 25)],
    }),
    seedTask({
      identifier: 'ACM-5',
      title: TASKS.asking,
      interactions: [
        {
          id: randomUUID(),
          kind: 'ask_user_questions',
          title: TASKS.asking,
          status: 'pending',
          payload: {
            version: 1,
            questions: [
              {
                id: 'color',
                prompt: ASKED.question,
                selectionMode: 'single',
                options: [
                  { id: 'blue', label: ASKED.choice },
                  { id: 'green', label: 'Zelená' },
                ],
              },
            ],
          },
        },
      ],
    }),
    seedTask({
      identifier: 'ACM-6',
      title: TASKS.elsewhere,
      interactions: [
        {
          id: randomUUID(),
          kind: 'request_secret',
          title: ASKED.elsewhere,
          status: 'pending',
          payload: { version: 1 },
        },
      ],
    }),
  );
};

const seedTalks = ({ hermes }: AgentWorld): void => {
  const startedAt = Date.now() / 1_000 - 3_600;
  const live = hermes.add({ id: 'hermes-3', profile: PROFILE.id, title: TALKS.live, startedAt });
  live.say('user', 'Kde sú uložené zálohy?');
  live.say('assistant', 'Zálohy sú na **druhom disku**.');
  const long = hermes.add({
    id: 'hermes-4',
    profile: PROFILE.id,
    title: TALKS.long,
    startedAt,
    isLive: false,
  });
  long.say('user', TALKS.firstOfLong);
  for (let index = 1; index < LONG_TALK; index += 1) {
    long.say(index % 2 === 0 ? 'user' : 'assistant', `Správa číslo ${String(index)}.`);
  }
  long.say('assistant', TALKS.lastOfLong);
};

export const startWorkWorld = async (): Promise<AgentWorld> => {
  const world = await startAgentWorld();
  seedTasks(world);
  seedTalks(world);
  return world;
};
