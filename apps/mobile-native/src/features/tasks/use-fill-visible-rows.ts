import type { ListPaging } from '@relay/client/react';
import { useEffect } from 'react';

const MIN_VISIBLE_ROWS = 20;

export const useFillVisibleRows = (visible: number, paging: ListPaging | null): void => {
  const wanted = paging !== null && paging.hasMore && visible < MIN_VISIBLE_ROWS;
  const loadMore = paging?.loadMore;
  const busy = paging === null || paging.loadingMore || paging.failed;
  useEffect(() => {
    if (!wanted || busy || loadMore === undefined) {
      return;
    }
    loadMore();
  }, [wanted, busy, loadMore]);
};
