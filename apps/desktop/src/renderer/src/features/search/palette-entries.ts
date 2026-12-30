import type { SearchResult } from '@relay/client';
import type { AgentRun, ChatSearchHit } from '@relay/shared';
import { runKeyOf } from '../agents/run-key';
import { placeKey, type SearchPlace } from './chat/search-place';
import type { DiscordHit } from './discord/discord-matches';
import type { SearchSection } from './section-order';

export type FoundEntry =
  | { readonly kind: 'result'; readonly key: string; readonly result: SearchResult }
  | { readonly kind: 'message'; readonly key: string; readonly hit: ChatSearchHit }
  | { readonly kind: 'run'; readonly key: string; readonly run: AgentRun }
  | { readonly kind: 'discord'; readonly key: string; readonly hit: DiscordHit };

export type PaletteEntry =
  | FoundEntry
  | { readonly kind: 'recent'; readonly key: string; readonly query: string }
  | { readonly kind: 'widen'; readonly key: string; readonly place: SearchPlace };

export type SectionEntries = Readonly<Record<SearchSection, readonly FoundEntry[]>>;

export const resultKey = ({ source, key }: SearchResult): string => `${source}:${key}`;

export const messageKey = ({ messageId }: ChatSearchHit): string => `message:${messageId}`;

export const runEntryKey = (run: AgentRun): string => `run:${runKeyOf(run)}`;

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

export const runEntry = (run: AgentRun): FoundEntry => ({
  kind: 'run',
  key: runEntryKey(run),
  run,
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
  wider: SearchPlace | null,
): readonly PaletteEntry[] => [
  ...order.flatMap((section) => sections[section]),
  ...(wider === null
    ? []
    : [{ kind: 'widen' as const, key: `widen:${placeKey(wider)}`, place: wider }]),
];
