import type { ChatConversationEntry } from '@relay/client';
import {
  type AgentOverview,
  type AgentRun,
  type ChatAttentionItem,
  type ThreadSummary,
} from '@relay/shared';
import type { RunKeys } from '../agents/postponed/use-postponed';
import { runKeyOf } from '../agents/run-key';
import { runsInState } from '../agents/run-order';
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
  readonly postponed: RunKeys;
  readonly postponedListed: boolean;
  readonly now: Date;
}

const COUNTED_SECTIONS: readonly NextSectionId[] = ['messages', 'attention'];
const TODO_SECTIONS: readonly NextSectionId[] = [...COUNTED_SECTIONS, 'postponed'];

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

export const attentionRuns = (overview: AgentOverview): AgentRun[] =>
  uniqueRuns([...runsInState(overview, 'needsMe'), ...runsInState(overview, 'failed')]);

const isFreshlyDone = (run: AgentRun, seen: SeenRuns, now: Date): boolean =>
  now.getTime() - Date.parse(run.updatedAt) < DONE_VISIBLE_MS && !isSeen(seen, run);

const mailItem = (thread: ThreadSummary): MailItem => ({
  kind: 'mail',
  key: `mail:${thread.id}`,
  at: thread.lastMessageAt,
  thread,
});

export const nextSections = (input: NextInput): readonly NextSection[] => {
  const { entries, overview, threads, seen, postponed, now } = input;
  const messages = waitingMessages(input.attention, entries);
  const asItem = (run: AgentRun): RunItem => runItem(run, input);
  const attention = attentionRuns(overview).map(asItem);
  return [
    { id: 'messages', items: messages.personal },
    { id: 'attention', items: attention.filter(({ key }) => !postponed.has(key)) },
    {
      id: 'postponed',
      items: input.postponedListed ? attention.filter(({ key }) => postponed.has(key)) : [],
    },
    { id: 'threads', items: messages.channelReplies },
    {
      id: 'done',
      items: uniqueRuns(runsInState(overview, 'done'))
        .filter((run) => isFreshlyDone(run, seen, now))
        .map(asItem),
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
  itemsOf(sections.filter(({ id }) => COUNTED_SECTIONS.includes(id))).length;
