import { useEffect, useMemo, useRef } from 'react';
import type { ListPaging } from '@relay/client/react';
import { folderKey } from '../../state/folders';
import { openKeyOf } from '../../state/open-item';
import { useUiStore } from '../../state/ui-store';
import { type ListItem, threadItem } from './list-items';
import { selectKey } from './selection';
import { replacementKeyOf } from './selection-fallback';
import { useCachedThread } from './use-cached-thread';
import { type SourceFailure, useFolderItems } from './use-folder-items';

export interface SelectionModel {
  readonly items: readonly ListItem[];
  readonly loading: boolean;
  readonly paging: ListPaging;
  readonly failures: readonly SourceFailure[];
  readonly selectedKey: string | null;
  readonly current: ListItem | null;
}

interface ListSnapshot {
  readonly list: string;
  readonly items: readonly ListItem[];
  readonly hasMore: boolean;
  readonly settled: boolean;
}

const useRemovalReplacement = (
  current: ListSnapshot,
  stored: string | undefined,
  present: boolean,
): string | null => {
  const seen = useRef<ListSnapshot | null>(null);
  const previous = seen.current;
  const replacement =
    present ||
    stored === undefined ||
    !current.settled ||
    previous === null ||
    previous.list !== current.list
      ? null
      : replacementKeyOf(stored, previous.items, current);
  const { list, items, hasMore, settled } = current;
  useEffect(() => {
    if (!settled) {
      return;
    }
    seen.current = { list, items, hasMore, settled };
    if (replacement === null) {
      return;
    }
    selectKey(replacement);
  }, [list, items, hasMore, settled, replacement]);
  return replacement;
};

const useListIdentity = (): string =>
  useUiStore((state) => `${folderKey(state.folder)}|${state.scope}|${state.query.trim()}`);

const useOpenedThread = (): ListItem | null => {
  const thread = useCachedThread(useUiStore((state) => state.openThreadId));
  return useMemo(() => (thread === null ? null : threadItem(thread)), [thread]);
};

export const useSelection = (): SelectionModel => {
  const { items, loading, paging, placeholder, failures } = useFolderItems();
  const list = useListIdentity();
  const stored = useUiStore((state) => state.selected[folderKey(state.folder)]);
  const openKey = useUiStore(openKeyOf);
  const present = stored !== undefined && items.some((item) => item.key === stored);
  const replacement = useRemovalReplacement(
    { list, items, hasMore: paging.hasMore, settled: !loading && !placeholder },
    stored,
    present,
  );
  const selectedKey = present ? stored : (replacement ?? items[0]?.key ?? null);
  const focusKey = openKey ?? selectedKey;
  const opened = useOpenedThread();
  return {
    items,
    loading,
    paging,
    failures,
    selectedKey,
    current: items.find((item) => item.key === focusKey) ?? opened,
  };
};
