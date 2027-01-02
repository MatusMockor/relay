import type { SearchResult } from '@relay/client';
import { agentWorkKeyOf, type ChatSearchHit } from '@relay/shared';
import { runKeyOf } from '../agents/run-key';
import type { WorkMatch } from './agents/work-matches';
import { placeKey, type SearchPlace } from './chat/search-place';
import type { DiscordHit } from './discord/discord-matches';
import type { SearchSection } from './section-order';

export type FoundEntry =
  | { readonly kind: 'result'; readonly key: string; readonly result: SearchResult }
  | { readonly kind: 'message'; readonly key: string; readonly hit: ChatSearchHit }
  | { readonly kind: 'work'; readonly key: string; readonly match: WorkMatch }
  | { readonly kind: 'discord'; readonly key: string; readonly hit: DiscordHit };

export type PaletteEntry =
  | FoundEntry
  | { readonly kind: 'recent'; readonly key: string; readonly query: string }
  | { readonly kind: 'older'; readonly key: string }
  | { readonly kind: 'widen'; readonly key: string; readonly place: SearchPlace };

export type SectionEntries = Readonly<Record<SearchSection, readonly FoundEntry[]>>;

export const resultKey = ({ source, key }: SearchResult): string => `${source}:${key}`;

export const messageKey = ({ messageId }: ChatSearchHit): string => `message:${messageId}`;

export const matchKey = (match: WorkMatch): string =>
  match.kind === 'run' ? `run:${runKeyOf(match.run)}` : `work:${agentWorkKeyOf(match.hit.ref)}`;

export const OLDER_ENTRY: PaletteEntry = { kind: 'older', key: 'older-work' };

export const discordKey = (hit: DiscordHit): string =>
  hit.kind === 'shortcut' ? `shortcut:${hit.shortcut.id}` : `check:${hit.check.key}`;

export const resultEntry = (result: SearchResult): FoundEntry => ({
  kind: 'result',
  key: resultKey(result),
  result,
});

export const messageEntry = (hit: ChatSearchHit): FoundEntry => ({
  kind: 'message',
  key: messageKey(hit),
  hit,
});

export const matchEntry = (match: WorkMatch): FoundEntry => ({
  kind: 'work',
  key: matchKey(match),
  match,
});

export const discordEntry = (hit: DiscordHit): FoundEntry => ({
  kind: 'discord',
  key: discordKey(hit),
  hit,
});

export const recentEntries = (queries: readonly string[]): readonly PaletteEntry[] =>
  queries.map((query) => ({ kind: 'recent', key: `recent:${query}`, query }));

export const foundEntries = (
  sections: SectionEntries,
  order: readonly SearchSection[],
  offersOlder: boolean,
  wider: SearchPlace | null,
): readonly PaletteEntry[] => [
  ...order.flatMap((section) => sections[section]),
  ...(offersOlder ? [OLDER_ENTRY] : []),
  ...(wider === null
    ? []
    : [{ kind: 'widen' as const, key: `widen:${placeKey(wider)}`, place: wider }]),
];
