import type { ChatConversationEntry } from '@relay/client';
import {
  type AgentOverview,
  type AgentRun,
  type AgentRunState,
  type ChatAttentionItem,
  type ThreadSummary,
} from '@relay/shared';
import { runKeyOf } from '../agents/run-key';
import type {
  MailItem,
  NextFilter,
  NextItem,
  NextSection,
  NextSectionId,
  RunItem,
} from './next-item';
import { waitingMessages } from './next-messages';
import { newestFirst } from './next-order';
import { DONE_VISIBLE_MS, isSeen, type SeenRuns } from './seen-runs';

export interface NextInput {
  readonly attention: readonly ChatAttentionItem[];
  readonly entries: readonly ChatConversationEntry[];
  readonly overview: AgentOverview;
  readonly discordRuns: ReadonlySet<string>;
  readonly threads: readonly ThreadSummary[];
  readonly seen: SeenRuns;
  readonly now: Date;
}

const TODO_SECTIONS: readonly NextSectionId[] = ['messages', 'attention'];

const URGENCY: Readonly<Partial<Record<AgentRunState, number>>> = { needsMe: 0, failed: 1 };

const urgencyOf = ({ run }: RunItem): number => URGENCY[run.state] ?? Infinity;

const mostUrgentFirst = (left: RunItem, right: RunItem): number =>
  urgencyOf(left) - urgencyOf(right) || newestFirst(left, right);

const runItem = (run: AgentRun, { discordRuns }: NextInput): RunItem => {
  const key = runKeyOf(run);
  return {
    kind: 'run',
    key,
    at: run.updatedAt,
    run,
    fromDiscord: discordRuns.has(key),
  };
};

const uniqueRuns = (runs: readonly AgentRun[]): AgentRun[] => [
  ...new Map(runs.map((run) => [runKeyOf(run), run])).values(),
];

export const attentionRuns = (runs: readonly AgentRun[]): AgentRun[] =>
  uniqueRuns(runs).filter(({ state }) => URGENCY[state] !== undefined);

const isFreshlyDone = (run: AgentRun, seen: SeenRuns, now: Date): boolean =>
  run.state === 'done' &&
  now.getTime() - Date.parse(run.updatedAt) < DONE_VISIBLE_MS &&
  !isSeen(seen, run);

const mailItem = (thread: ThreadSummary): MailItem => ({
  kind: 'mail',
  key: `mail:${thread.id}`,
  at: thread.lastMessageAt,
  thread,
});

export const nextSections = (input: NextInput): readonly NextSection[] => {
  const { attention, entries, overview, threads, seen, now } = input;
  const runs = overview.flatMap((snapshot) => snapshot.runs);
  const messages = waitingMessages(attention, entries);
  const asItem = (run: AgentRun): RunItem => runItem(run, input);
  return [
    { id: 'messages', items: messages.personal },
    { id: 'attention', items: attentionRuns(runs).map(asItem).sort(mostUrgentFirst) },
    { id: 'threads', items: messages.channelReplies },
    {
      id: 'done',
      items: uniqueRuns(runs)
        .filter((run) => isFreshlyDone(run, seen, now))
        .map(asItem)
        .sort(newestFirst),
    },
    {
      id: 'mail',
      items: threads
        .filter(({ unread }) => unread)
        .map(mailItem)
        .sort(newestFirst),
    },
  ];
};

export const filteredSections = (
  sections: readonly NextSection[],
  filter: NextFilter,
): readonly NextSection[] =>
  filter === 'all' ? sections : sections.filter(({ id }) => TODO_SECTIONS.includes(id));

export const itemsOf = (sections: readonly NextSection[]): readonly NextItem[] =>
  sections.flatMap(({ items }) => items);

export const nextCountOf = (sections: readonly NextSection[]): number =>
  itemsOf(filteredSections(sections, 'todo')).length;
