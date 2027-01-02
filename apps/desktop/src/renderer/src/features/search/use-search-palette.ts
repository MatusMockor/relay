import { useId, useState } from 'react';
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '../../state/search-filters';
import { useUiStore } from '../../state/ui-store';
import type { SearchPlace } from './chat/search-place';
import { type SearchPlaceModel, useSearchPlace } from './chat/use-search-place';
import { matchKey, OLDER_ENTRY, type PaletteEntry, recentEntries } from './palette-entries';
import { readRecentSearches } from './recent-searches';
import { showResultsInList } from './search-actions';
import { type SearchChip, toggleChip } from './search-filters';
import { type Found, useFound } from './use-found';
import { useOpenEntry } from './use-open-entry';

export interface SearchPaletteModel extends Found {
  readonly query: string;
  readonly filters: SearchFilters;
  readonly places: SearchPlaceModel;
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
  const { overlay, searchOpen, query } = useUiStore.getState();
  if (overlay?.kind === 'search' && overlay.query !== undefined) {
    return overlay.query;
  }
  return searchOpen ? query : '';
};

const initialFilters = (): SearchFilters =>
  useUiStore.getState().searchFilters ?? DEFAULT_SEARCH_FILTERS;

const activeEntry = (
  entries: readonly PaletteEntry[],
  cursorKey: string | null,
  { older }: Found,
): PaletteEntry | undefined => {
  const pointed = entries.find(({ key }) => key === cursorKey);
  if (pointed === undefined && cursorKey === OLDER_ENTRY.key && older.asked) {
    const [first] = older.items;
    return first && entries.find(({ key }) => key === matchKey(first));
  }
  return pointed ?? entries[0];
};

export const useSearchPalette = (): SearchPaletteModel => {
  const openEntry = useOpenEntry();
  const [query, setQueryValue] = useState(initialQuery);
  const [filters, setFilters] = useState(initialFilters);
  const [cursorKey, setCursorKey] = useState<string | null>(null);
  const [recent] = useState(readRecentSearches);
  const listId = useId();
  const [followActive, setFollowActive] = useState(false);
  const places = useSearchPlace();
  const found = useFound(query, filters, places);
  const entries = query.trim() === '' ? recentEntries(recent) : found.entries;
  const active = activeEntry(entries, cursorKey, found);
  const setQuery = (value: string) => {
    setQueryValue(value);
    setCursorKey(null);
  };
  const choosePlace = (next: SearchPlace) => {
    places.choose(next);
    setCursorKey(null);
  };
  return {
    ...found,
    query,
    filters,
    places,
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
      const index = active === undefined ? entries.length : entries.indexOf(active);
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
      if (entry.kind === 'older') {
        setCursorKey(entry.key);
        found.older.ask();
        return;
      }
      if (entry.kind === 'widen') {
        choosePlace(entry.place);
        return;
      }
      openEntry(entry, query);
    },
    showAll: () => {
      if (found.inMail) {
        showResultsInList(query, filters);
      }
    },
  };
};
