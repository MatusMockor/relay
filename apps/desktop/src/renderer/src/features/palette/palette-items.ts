import type { ThreadSummary } from '@relay/shared';
import type { Command } from './command';
import { commandGroups } from './rank-commands';

export type PaletteItem =
  | { readonly kind: 'command'; readonly command: Command }
  | { readonly kind: 'thread'; readonly thread: ThreadSummary }
  | { readonly kind: 'search'; readonly query: string };

export interface PaletteGroup {
  readonly title: string;
  readonly items: readonly PaletteItem[];
}

export const THREADS_TITLE = 'Konverzácie';
export const SEARCH_TITLE = 'Hľadanie';

export const itemKey = (item: PaletteItem): string => {
  if (item.kind === 'search') {
    return 'search-everywhere';
  }
  return item.kind === 'command' ? item.command.id : item.thread.id;
};

export const paletteGroups = (
  commands: readonly Command[],
  threads: readonly ThreadSummary[],
  query: string,
): readonly PaletteGroup[] => {
  const text = query.trim();
  const groups: readonly PaletteGroup[] = [
    ...commandGroups(commands, query).map((group) => ({
      title: group.title,
      items: group.commands.map((command) => ({ kind: 'command' as const, command })),
    })),
    {
      title: THREADS_TITLE,
      items: threads.map((thread) => ({ kind: 'thread' as const, thread })),
    },
    { title: SEARCH_TITLE, items: text === '' ? [] : [{ kind: 'search', query: text }] },
  ];
  return groups.filter(({ items }) => items.length > 0);
};
