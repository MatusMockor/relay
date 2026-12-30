import type { ChatConversationEntry } from '@relay/client';
import {
  type AgentOverview,
  type AgentRun,
  type AgentRunState,
  type ChatAttentionItem,
  type ChatMessage,
  isChatThreadOnly,
  isUnreadChatMessage,
  type ThreadSummary,
} from '@relay/shared';
import { runKeyOf } from '../agents/run-key';
import type {
  MailItem,
  MessageItem,
  NextFilter,
  NextItem,
  NextSection,
  NextSectionId,
  RunItem,
} from './next-item';
import { isThreadReply } from './thread-reply';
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

const newestFirst = (left: NextItem, right: NextItem): number =>
  Date.parse(right.at) - Date.parse(left.at) || left.key.localeCompare(right.key);

const urgencyOf = ({ run }: RunItem): number => URGENCY[run.state] ?? Infinity;

const mostUrgentFirst = (left: RunItem, right: RunItem): number =>
  urgencyOf(left) - urgencyOf(right) || newestFirst(left, right);

const messageKeyOf = (message: ChatMessage): string =>
  isThreadReply(message)
    ? `thread:${message.conversationId}:${String(message.threadTs)}`
    : `message:${message.conversationId}`;

const isWaiting = (message: ChatMessage, { conversation }: ChatConversationEntry): boolean =>
  isChatThreadOnly(message) || isUnreadChatMessage(message, conversation.lastReadTs);

export const messageItems = (
  attention: readonly ChatAttentionItem[],
  entries: readonly ChatConversationEntry[],
): MessageItem[] => {
  const byId = new Map(entries.map((entry) => [entry.conversation.id, entry]));
  return attention
    .flatMap(({ message, isMention }): MessageItem[] => {
      const entry = byId.get(message.conversationId);
      if (entry === undefined || !isWaiting(message, entry)) {
        return [];
      }
      return [
        {
          kind: 'message',
          key: messageKeyOf(message),
          at: message.sentAt,
          message,
          isMention,
          entry,
        },
      ];
    })
    .sort(newestFirst);
};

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
  const asItem = (run: AgentRun): RunItem => runItem(run, input);
  return [
    { id: 'messages', items: messageItems(attention, entries) },
    { id: 'attention', items: attentionRuns(runs).map(asItem).sort(mostUrgentFirst) },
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
