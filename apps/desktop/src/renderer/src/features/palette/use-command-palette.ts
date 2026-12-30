import { useId, useState } from 'react';
import { useSourceVisible } from '../../data/hooks/use-source-visibility';
import { setUi } from '../../state/ui-store';
import { openThread } from '../mail/navigation';
import { searchEverywhereFor } from '../search/search-actions';
import { itemKey, type PaletteGroup, paletteGroups, type PaletteItem } from './palette-items';
import { useCommands } from './use-commands';
import { useThreadMatches } from './use-thread-matches';

export interface CommandPaletteModel {
  readonly query: string;
  readonly groups: readonly PaletteGroup[];
  readonly active: PaletteItem | undefined;
  readonly listId: string;
  readonly followActive: boolean;
  readonly optionId: (item: PaletteItem) => string;
  readonly setQuery: (value: string) => void;
  readonly hover: (item: PaletteItem) => void;
  readonly move: (delta: number) => void;
  readonly run: (item: PaletteItem | undefined) => void;
}

export const closeCommandPalette = (): void => {
  setUi({ overlay: null });
};

const runItem = (item: PaletteItem | undefined): void => {
  if (item === undefined) {
    return;
  }
  if (item.kind === 'search') {
    searchEverywhereFor(item.query);
    return;
  }
  closeCommandPalette();
  if (item.kind === 'command') {
    item.command.run();
    return;
  }
  openThread(item.thread.id);
};

export const useCommandPalette = (): CommandPaletteModel => {
  const listId = useId();
  const [query, setQueryValue] = useState('');
  const [cursorKey, setCursorKey] = useState<string | null>(null);
  const [followActive, setFollowActive] = useState(false);
  const commands = useCommands();
  const threads = useThreadMatches(query, useSourceVisible('mail'));
  const groups = paletteGroups(commands, threads, query);
  const items = groups.flatMap((group) => group.items);
  const active = items.find((item) => itemKey(item) === cursorKey) ?? items[0];
  return {
    query,
    groups,
    active,
    listId,
    followActive,
    optionId: (item) => `${listId}-${String(items.indexOf(item))}`,
    setQuery: (value) => {
      setQueryValue(value);
      setCursorKey(null);
    },
    hover: (item) => {
      setFollowActive(false);
      setCursorKey(itemKey(item));
    },
    move: (delta) => {
      const index = active === undefined ? 0 : items.indexOf(active);
      const next = items[Math.max(0, Math.min(items.length - 1, index + delta))];
      setFollowActive(true);
      setCursorKey(next === undefined ? null : itemKey(next));
    },
    run: runItem,
  };
};
