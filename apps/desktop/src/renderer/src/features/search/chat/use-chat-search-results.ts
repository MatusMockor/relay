import {
  type ChatSearchRequest,
  type ProviderChatSearch,
  useProviderChatSearches,
  useStoredChatSearch,
} from '@relay/client/react';
import type { ChatConnection, ChatSearchHit } from '@relay/shared';
import { compareChatTs } from '@relay/shared';
import { useOnline } from '../use-online';
import { type ChatSearchProblem, problemsOf } from './chat-search-problems';
import { type PlaceNames, placeKey, searchesChat, type SearchPlace } from './search-place';
import { useSettledValue } from './use-settled-value';

export const CHAT_SEARCH_DELAY_MS = 500;
const MIN_PROVIDER_QUERY = 2;
const SHORT_LIST = 8;
const LONG_LIST = 30;

export type StoredChatStatus = 'idle' | 'pending' | 'ready' | 'error';

export interface ChatSearchResults {
  readonly stored: readonly ChatSearchHit[];
  readonly storedStatus: StoredChatStatus;
  readonly older: readonly ChatSearchHit[];
  readonly olderPending: boolean;
  readonly olderAsked: boolean;
  readonly problems: readonly ChatSearchProblem[];
}

const searchedConnections = (
  place: SearchPlace,
  { connections }: PlaceNames,
): readonly ChatConnection[] =>
  place.kind === 'workspace' || place.kind === 'conversation'
    ? connections.filter(({ id }) => id === place.connectionId)
    : connections;

const requestFor = (place: SearchPlace, query: string): ChatSearchRequest => ({
  query,
  connectionId: place.kind === 'workspace' ? place.connectionId : null,
  limit: place.kind === 'everything' ? SHORT_LIST : LONG_LIST,
  ...(place.kind === 'conversation' ? { conversationId: place.conversationId } : {}),
});

const inShownConversations = (
  hits: readonly ChatSearchHit[],
  { entries }: PlaceNames,
): readonly ChatSearchHit[] => {
  const shown = new Set(entries.map(({ conversation }) => conversation.id));
  return hits.filter(({ conversationId }) => shown.has(conversationId));
};

const olderThanStored = (
  searches: readonly ProviderChatSearch[],
  stored: readonly ChatSearchHit[],
): readonly ChatSearchHit[] => {
  const known = new Set(stored.map(({ messageId }) => messageId));
  return searches
    .flatMap(({ hits }) => hits)
    .filter(({ messageId }) => !known.has(messageId))
    .sort((left, right) => compareChatTs(right.ts, left.ts))
    .slice(0, LONG_LIST);
};

const storedStatus = (
  active: boolean,
  { data, isError }: { readonly data: unknown; readonly isError: boolean },
): StoredChatStatus => {
  if (!active) {
    return 'idle';
  }
  if (data !== undefined) {
    return 'ready';
  }
  return isError ? 'error' : 'pending';
};

export const useChatSearchResults = (
  text: string,
  place: SearchPlace,
  names: PlaceNames,
  allowed: boolean,
): ChatSearchResults => {
  const online = useOnline();
  const query = text.trim();
  const active = allowed && searchesChat(place) && query !== '';
  const request = active ? requestFor(place, query) : null;
  const stored = useStoredChatSearch(request);
  const askable = active && query.length >= MIN_PROVIDER_QUERY;
  const key = askable ? `${placeKey(place)}|${query}` : '';
  const settled = useSettledValue(key, CHAT_SEARCH_DELAY_MS) === key;
  const connections = searchedConnections(place, names);
  const reachable = connections.filter(({ status }) => online && status === 'ok');
  const searches = useProviderChatSearches(
    askable && settled && request !== null ? { ...request, limit: LONG_LIST } : null,
    reachable.map(({ id }) => id),
  );
  const waiting = askable && reachable.length > 0 && !settled;
  const hits = inShownConversations(stored.data ?? [], names);
  return {
    stored: hits,
    storedStatus: storedStatus(active, stored),
    older: inShownConversations(olderThanStored(searches, hits), names),
    olderPending: waiting || searches.some(({ pending }) => pending),
    olderAsked: askable && reachable.length > 0,
    problems: askable ? problemsOf(connections, searches, online) : [],
  };
};
