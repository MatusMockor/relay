import type { SearchResult } from '@relay/client';
import type { ChatSearchHit } from '@relay/shared';
import { placeKey, type SearchPlace } from './chat/search-place';
import type { ChatSearchResults } from './chat/use-chat-search-results';
import type { SearchResults } from './use-search-results';

export type PaletteEntry =
  | { readonly kind: 'recent'; readonly key: string; readonly query: string }
  | { readonly kind: 'result'; readonly key: string; readonly result: SearchResult }
  | { readonly kind: 'message'; readonly key: string; readonly hit: ChatSearchHit }
  | { readonly kind: 'widen'; readonly key: string; readonly place: SearchPlace };

export const resultKey = ({ source, key }: SearchResult): string => `${source}:${key}`;

export const messageKey = ({ messageId }: ChatSearchHit): string => `message:${messageId}`;

const resultEntry = (result: SearchResult): PaletteEntry => ({
  kind: 'result',
  key: resultKey(result),
  result,
});

const messageEntry = (hit: ChatSearchHit): PaletteEntry => ({
  kind: 'message',
  key: messageKey(hit),
  hit,
});

export const recentEntries = (queries: readonly string[]): readonly PaletteEntry[] =>
  queries.map((query) => ({ kind: 'recent', key: `recent:${query}`, query }));

export const foundEntries = (
  mail: SearchResults,
  chat: ChatSearchResults,
  wider: SearchPlace | null,
): readonly PaletteEntry[] => [
  ...mail.local.map(resultEntry),
  ...chat.stored.map(messageEntry),
  ...mail.server.map(resultEntry),
  ...chat.older.map(messageEntry),
  ...(wider === null
    ? []
    : [{ kind: 'widen' as const, key: `widen:${placeKey(wider)}`, place: wider }]),
];
