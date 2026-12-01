import type { ListPaging } from '@relay/client/react';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from 'react';

export interface PageLoader {
  readonly end: RefObject<HTMLDivElement | null>;
  readonly load: () => void;
}

const LOAD_AHEAD = '0px 0px 400px 0px';

export const usePageLoader = (
  paging: ListPaging,
  cursor: string | null,
  scroller: RefObject<HTMLElement | null>,
): PageLoader => {
  const end = useRef<HTMLDivElement>(null);
  const latest = useRef(paging);
  const started = useRef<ListPaging | null>(null);
  useLayoutEffect(() => {
    latest.current = paging;
  }, [paging]);
  const load = useCallback(() => {
    const current = latest.current;
    if (!current.hasMore || current.loadingMore || started.current === current) {
      return;
    }
    started.current = current;
    current.retry();
  }, []);
  useEffect(() => {
    const target = end.current;
    if (cursor === null || target === null || !('IntersectionObserver' in window)) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (latest.current.failed || !entries.some(({ isIntersecting }) => isIntersecting)) {
          return;
        }
        load();
      },
      { root: scroller.current, rootMargin: LOAD_AHEAD },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [cursor, load, scroller]);
  return { end, load };
};
