import type { SearchFilters } from '../../state/search-filters';
import { type RunResults, useRunResults } from './agents/use-run-results';
import { hasMailFilters, searchesMail, type SearchPlace, widerPlace } from './chat/search-place';
import { type ChatSearchResults, useChatSearchResults } from './chat/use-chat-search-results';
import type { SearchPlaceModel } from './chat/use-search-place';
import type { DiscordHit } from './discord/discord-matches';
import { useDiscordResults } from './discord/use-discord-results';
import {
  discordEntry,
  foundEntries,
  messageEntry,
  type PaletteEntry,
  resultEntry,
  runEntry,
} from './palette-entries';
import { type SearchSection, sectionOrder } from './section-order';
import type { ShownMatches } from './shown-matches';
import { type SearchResults, useSearchResults } from './use-search-results';

export interface Found {
  readonly inMail: boolean;
  readonly mailOnlyFilters: boolean;
  readonly results: SearchResults;
  readonly chat: ChatSearchResults;
  readonly runs: RunResults;
  readonly discord: ShownMatches<DiscordHit>;
  readonly wider: SearchPlace | null;
  readonly order: readonly SearchSection[];
  readonly entries: readonly PaletteEntry[];
}

export const useFound = (
  query: string,
  filters: SearchFilters,
  { place, places, names, sources, fromMail }: SearchPlaceModel,
): Found => {
  const inMail = sources.mail && searchesMail(place);
  const everywhere = place.kind === 'everything';
  const mailOnlyFilters = inMail && hasMailFilters(filters);
  const beyondMail = everywhere && !mailOnlyFilters;
  const results = useSearchResults(inMail ? query : '', filters);
  const chat = useChatSearchResults(query, place, names, sources.chat && !mailOnlyFilters);
  const runs = useRunResults(beyondMail ? query : '', sources.agents);
  const discord = useDiscordResults(query, beyondMail && sources.discord);
  const settled = results.localStatus !== 'pending' && chat.storedStatus !== 'pending';
  const wider = settled ? widerPlace(place, places) : null;
  const order = sectionOrder(fromMail);
  const sections = {
    chat: chat.stored.map(messageEntry),
    agents: runs.items.map(runEntry),
    discord: discord.items.map(discordEntry),
    mail: results.local.map(resultEntry),
    olderChat: chat.older.map(messageEntry),
    olderMail: results.server.map(resultEntry),
  };
  return {
    inMail,
    mailOnlyFilters: everywhere && mailOnlyFilters,
    results,
    chat,
    runs,
    discord,
    wider,
    order,
    entries: foundEntries(sections, order, wider),
  };
};
