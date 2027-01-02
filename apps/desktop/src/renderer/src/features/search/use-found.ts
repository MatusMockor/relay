import type { SearchFilters } from '../../state/search-filters';
import { type RunResults, useRunResults } from './agents/use-run-results';
import { type OlderWork, useOlderWork } from './agents/use-older-work';
import {
  hasMailFilters,
  searchesAgents,
  searchesMail,
  type SearchPlace,
  widerPlace,
} from './chat/search-place';
import { type ChatSearchResults, useChatSearchResults } from './chat/use-chat-search-results';
import type { SearchPlaceModel } from './chat/use-search-place';
import { type DiscordResults, useDiscordResults } from './discord/use-discord-results';
import {
  discordEntry,
  foundEntries,
  matchEntry,
  messageEntry,
  type PaletteEntry,
  resultEntry,
} from './palette-entries';
import { SCOPE_LIMIT, SECTION_LIMIT } from './shown-matches';
import { type SearchSection, sectionOrder } from './section-order';
import { type SearchResults, useSearchResults } from './use-search-results';

export interface Found {
  readonly inMail: boolean;
  readonly mailOnlyFilters: boolean;
  readonly results: SearchResults;
  readonly chat: ChatSearchResults;
  readonly runs: RunResults;
  readonly older: OlderWork;
  readonly offersOlder: boolean;
  readonly discord: DiscordResults;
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
  const workQuery = searchesAgents(place) && !mailOnlyFilters ? query : '';
  const limit = everywhere ? SECTION_LIMIT : SCOPE_LIMIT;
  const runs = useRunResults(workQuery, sources.agents, limit);
  const older = useOlderWork(workQuery, sources.agents, runs.items);
  const discord = useDiscordResults(query, beyondMail && sources.discord);
  const settled = results.localStatus !== 'pending' && chat.storedStatus !== 'pending';
  const offersOlder =
    settled && runs.status !== 'pending' && !older.asked && older.offered.length > 0;
  const wider = settled ? widerPlace(place, places) : null;
  const order = sectionOrder(fromMail);
  const sections = {
    chat: chat.stored.map(messageEntry),
    agents: runs.items.map(matchEntry),
    discord: discord.items.map(discordEntry),
    mail: results.local.map(resultEntry),
    olderChat: chat.older.map(messageEntry),
    olderMail: results.server.map(resultEntry),
    olderAgents: older.items.map(matchEntry),
  };
  return {
    inMail,
    mailOnlyFilters: everywhere && mailOnlyFilters,
    results,
    chat,
    runs,
    older,
    offersOlder,
    discord,
    wider,
    order,
    entries: foundEntries(sections, order, offersOlder, wider),
  };
};
