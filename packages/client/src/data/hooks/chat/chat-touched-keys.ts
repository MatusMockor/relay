import {
  type ChangedChatMessage,
  type ChatEvent,
  chatMessageId,
  type ChatSearchAnswer,
  compareChatTs,
} from '@relay/shared';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import { chatKeys } from './chat-keys';
import type { ChatHistoryPage } from './use-chat-messages';

type MessagesChanged = Extract<ChatEvent, { type: 'messages.changed' }>;

const isRewrite = ({ kind }: ChangedChatMessage): boolean =>
  kind === 'edited' || kind === 'removed';

const isInWindow = (
  { ts, kind }: ChangedChatMessage,
  data: InfiniteData<ChatHistoryPage> | undefined,
): boolean => {
  if (data === undefined) {
    return kind !== 'added';
  }
  const loaded = data.pages.flatMap(({ messages }) => messages.map((message) => message.ts)).sort();
  const [oldest] = loaded;
  const newest = loaded.at(-1);
  if (oldest === undefined || newest === undefined) {
    return true;
  }
  const reachesEnd = data.pages[0]?.hasNewer === false;
  return compareChatTs(ts, oldest) >= 0 && (reachesEnd || compareChatTs(ts, newest) <= 0);
};

const touchedWindows = (
  queryClient: QueryClient,
  { conversationId, threadTs, changes }: MessagesChanged,
): QueryKey[] => {
  if (changes !== undefined && threadTs !== null) {
    return [];
  }
  return queryClient
    .getQueriesData<InfiniteData<ChatHistoryPage>>({
      queryKey: chatKeys.historyWindows(conversationId),
    })
    .filter(([, data]) => changes?.some((change) => isInWindow(change, data)) ?? true)
    .map(([key]) => key);
};

const touchedStoredSearches = ({ changes }: MessagesChanged): QueryKey[] =>
  changes?.every(({ kind }) => kind === 'updated') === true ? [] : [chatKeys.storedSearches()];

const touchedSearches = (
  queryClient: QueryClient,
  { conversationId, changes = [] }: MessagesChanged,
): QueryKey[] => {
  const rewritten = new Set(
    changes.filter(isRewrite).map(({ ts }) => chatMessageId(conversationId, ts)),
  );
  return queryClient
    .getQueriesData<ChatSearchAnswer>({ queryKey: chatKeys.searches() })
    .filter(([, answer]) => answer?.hits.some(({ messageId }) => rewritten.has(messageId)) ?? false)
    .map(([key]) => key);
};

export const touchedChatKeys = (queryClient: QueryClient, event: ChatEvent): QueryKey[] =>
  event.type === 'messages.changed'
    ? [
        ...touchedWindows(queryClient, event),
        ...touchedStoredSearches(event),
        ...touchedSearches(queryClient, event),
      ]
    : [];
