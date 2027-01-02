import { type RefObject, useCallback, useLayoutEffect } from 'react';
import { noteEndShown } from '../live/work-store';
import { useOpenedWork } from '../work-context';
import type { FeedPlaces } from './feed-places';

export interface EndShownOptions {
  readonly places: FeedPlaces;
  readonly scrollRef: RefObject<HTMLElement | null>;
  readonly fresh: boolean;
}

export const useEndShown = ({ places, scrollRef, fresh }: EndShownOptions): void => {
  const { work } = useOpenedWork();
  const check = useCallback(() => {
    if (fresh && places.showsEnd()) {
      noteEndShown(work);
    }
  }, [fresh, places, work]);
  useLayoutEffect(check);
  useLayoutEffect(() => {
    const element = scrollRef.current;
    const forget = places.onSettled(check);
    element?.addEventListener('scroll', check, { passive: true });
    return () => {
      forget();
      element?.removeEventListener('scroll', check);
    };
  }, [check, places, scrollRef]);
};
