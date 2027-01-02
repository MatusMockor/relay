import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react';
import { type FeedPlace, type FeedPlaces, LEAVING_EVENTS } from './feed-places';

export interface PlaceUntilFreshOptions {
  readonly places: FeedPlaces;
  readonly scrollRef: RefObject<HTMLElement | null>;
  readonly opensAt: FeedPlace | null;
  readonly fresh: boolean;
}

export const usePlaceUntilFresh = ({
  places,
  scrollRef,
  opensAt,
  fresh,
}: PlaceUntilFreshOptions): ((place: FeedPlace) => void) => {
  const kept = useRef(opensAt);
  useLayoutEffect(() => {
    if (!fresh && kept.current?.atEnd === true) {
      kept.current = places.seenEnd() ?? kept.current;
    }
  });
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (kept.current === null || element === null) {
      return undefined;
    }
    if (fresh) {
      places.show(kept.current);
      kept.current = null;
      return undefined;
    }
    const frame = element.parentElement ?? element;
    const keep = () => {
      kept.current = places.current() ?? kept.current;
    };
    const leave = () => {
      element.addEventListener('scroll', keep, { passive: true });
    };
    LEAVING_EVENTS.forEach((name) => {
      frame.addEventListener(name, leave, { passive: true });
    });
    return () => {
      element.removeEventListener('scroll', keep);
      LEAVING_EVENTS.forEach((name) => {
        frame.removeEventListener(name, leave);
      });
    };
  }, [fresh, places, scrollRef]);
  return useCallback(
    (place) => {
      places.show(place);
      kept.current = kept.current === null ? null : place;
    },
    [places],
  );
};
