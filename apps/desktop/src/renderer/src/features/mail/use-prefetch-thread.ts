import { queryKeys, useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useUiStore } from '../../state/ui-store';
import type { ListItem } from './list-items';

const PREFETCH_STALE_MS = 15_000;
const SELECTION_PREFETCH_DELAY_MS = 150;

export const usePrefetchThread = () => {
  const client = useClient();
  const queryClient = useQueryClient();
  return useCallback(
    (item: ListItem) => {
      if (item.kind !== 'thread') {
        return;
      }
      const { id } = item.thread;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.thread(id),
        queryFn: () => client.getThread(id),
        staleTime: PREFETCH_STALE_MS,
      });
    },
    [client, queryClient],
  );
};

export const usePrefetchSelectedThread = (
  items: readonly ListItem[],
  selectedKey: string | null,
): void => {
  const prefetch = usePrefetchThread();
  const openThreadId = useUiStore((state) => state.openThreadId);
  const previousKey = useRef<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    const previous = previousKey.current;
    previousKey.current = selectedKey;
    if (previous === null || selectedKey === null || previous === selectedKey) {
      return undefined;
    }
    if (openThreadId !== null) {
      return undefined;
    }
    const timer = setTimeout(() => {
      if (useUiStore.getState().openThreadId !== null) {
        return;
      }
      const selected = itemsRef.current.find((item) => item.key === selectedKey);
      if (selected !== undefined) {
        prefetch(selected);
      }
    }, SELECTION_PREFETCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [openThreadId, prefetch, selectedKey]);
};
