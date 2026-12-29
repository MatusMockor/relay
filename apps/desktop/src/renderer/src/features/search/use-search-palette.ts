import { useId, useState } from 'react';
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '../../state/search-filters';
import { useUiStore } from '../../state/ui-store';
import { openChatHit } from './chat/open-chat-hit';
import { hasMailFilters, searchesMail, type SearchPlace, widerPlace } from './chat/search-place';
import { type ChatSearchResults, useChatSearchResults } from './chat/use-chat-search-results';
import { type SearchPlaceModel, useSearchPlace } from './chat/use-search-place';
import { foundEntries, type PaletteEntry, recentEntries } from './palette-entries';
import { readRecentSearches } from './recent-searches';
import { openSearchResult, showResultsInList } from './search-actions';
import { type SearchChip, toggleChip } from './search-filters';
import { type SearchResults, useSearchResults } from './use-search-results';

export interface SearchPaletteModel {
  readonly query: string;
  readonly filters: SearchFilters;
  readonly places: SearchPlaceModel;
  readonly results: SearchResults;
  readonly chat: ChatSearchResults;
  readonly wider: SearchPlace | null;
  readonly entries: readonly PaletteEntry[];
  readonly active: PaletteEntry | undefined;
  readonly listId: string;
  readonly followActive: boolean;
  readonly optionId: (entry: PaletteEntry) => string;
  readonly setQuery: (value: string) => void;
  readonly toggle: (chip: SearchChip) => void;
  readonly choosePlace: (place: SearchPlace) => void;
  readonly hover: (entry: PaletteEntry) => void;
  readonly move: (delta: number) => void;
  readonly pick: (entry: PaletteEntry | undefined) => void;
  readonly showAll: () => void;
}

const initialQuery = (): string => {
  const ui = useUiStore.getState();
  return ui.searchOpen ? ui.query : '';
};

const initialFilters = (): SearchFilters =>
  useUiStore.getState().searchFilters ?? DEFAULT_SEARCH_FILTERS;

export const useSearchPalette = (): SearchPaletteModel => {
  const [query, setQueryValue] = useState(initialQuery);
  const [filters, setFilters] = useState(initialFilters);
  const [cursorKey, setCursorKey] = useState<string | null>(null);
  const [recent] = useState(readRecentSearches);
  const listId = useId();
  const [followActive, setFollowActive] = useState(false);
  const places = useSearchPlace();
  const { place } = places;
  const inMail = searchesMail(place);
  const results = useSearchResults(inMail ? query : '', filters);
  const chat = useChatSearchResults(
    query,
    place,
    places.names,
    !inMail || !hasMailFilters(filters),
  );
  const settled = results.localStatus !== 'pending' && chat.storedStatus !== 'pending';
  const wider = settled ? widerPlace(place, places.places) : null;
  const entries = query.trim() === '' ? recentEntries(recent) : foundEntries(results, chat, wider);
  const active = entries.find((entry) => entry.key === cursorKey) ?? entries[0];
  const setQuery = (value: string) => {
    setQueryValue(value);
    setCursorKey(null);
  };
  const choosePlace = (next: SearchPlace) => {
    places.choose(next);
    setCursorKey(null);
  };
  return {
    query,
    filters,
    places,
    results,
    chat,
    wider,
    entries,
    active,
    listId,
    followActive,
    optionId: (entry) => `${listId}-${String(entries.indexOf(entry))}`,
    setQuery,
    toggle: (chip) => {
      setFilters((current) => toggleChip(current, chip));
      setCursorKey(null);
    },
    choosePlace,
    hover: (entry) => {
      setFollowActive(false);
      setCursorKey(entry.key);
    },
    move: (delta) => {
      const index = active === undefined ? 0 : entries.indexOf(active);
      const next = entries[Math.max(0, Math.min(entries.length - 1, index + delta))];
      setFollowActive(true);
      setCursorKey(next?.key ?? null);
    },
    pick: (entry) => {
      if (entry === undefined) {
        return;
      }
      if (entry.kind === 'recent') {
        setQuery(entry.query);
        return;
      }
      if (entry.kind === 'widen') {
        choosePlace(entry.place);
        return;
      }
      if (entry.kind === 'message') {
        openChatHit(entry.hit, query);
        return;
      }
      openSearchResult(entry.result.thread.id, query);
    },
    showAll: () => {
      if (inMail) {
        showResultsInList(query, filters);
      }
    },
  };
};
