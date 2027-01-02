import { useLayoutEffect, useRef, useState } from 'react';
import type { FeedReturn } from '../../messenger/list/FeedFrame';
import type { FeedView } from '../../messenger/list/use-feed-virtualizer';
import type { ReadingPlace } from '../live/reading-place';
import { keepReadingPlace } from '../live/work-store';
import { useOpenedWork } from '../work-context';
import { endFeedJump, useFeedJump } from './feed-jump';
import { type FeedPlace, FeedPlaces } from './feed-places';
import type { WorkRow } from './feed-rows';
import { useEndShown } from './use-end-shown';
import { usePlaceUntilFresh } from './use-place-until-fresh';
import { assignmentToggleOf, type FeedToggles } from './use-item-toggles';

const BACK_LABEL = 'Späť na miesto';
const SPACE_ABOVE = 18;

const holdsEntry = (row: WorkRow, entryId: string): boolean =>
  row.kind === 'item' &&
  (row.content?.id === entryId || row.steps.some(({ id }) => id === entryId));

const focusableKey = (rows: readonly WorkRow[], key: string): string | null => {
  const index = rows.findIndex((row) => row.key === key);
  return index < 0 ? null : (rows.slice(index).find(({ kind }) => kind === 'item')?.key ?? null);
};

export interface FeedTravelOptions {
  readonly sourceKey: string;
  readonly rows: readonly WorkRow[];
  readonly feed: FeedView;
  readonly toggles: FeedToggles;
  readonly opensAt: ReadingPlace | null;
  readonly fresh: boolean;
  readonly focus: (key: string) => void;
}

export const useFeedTravel = (options: FeedTravelOptions): FeedReturn | null => {
  const { work } = useOpenedWork();
  const jump = useFeedJump(work);
  const latest = useRef(options);
  latest.current = options;
  const { scrollRef } = options.feed;
  const [places] = useState(() => new FeedPlaces(scrollRef, () => latest.current.feed.virtualizer));
  const [read, setRead] = useState<FeedPlace | null>(null);
  const landed = useRef<FeedPlace | null>(null);

  useLayoutEffect(() => {
    const { opensAt, sourceKey } = latest.current;
    if (opensAt?.atEnd === true) {
      places.showEnd();
    }
    if (opensAt?.atEnd === false) {
      places.show(opensAt);
    }
    return () => {
      places.stop();
      const place = places.current();
      if (place !== null) {
        const { open } = latest.current.toggles;
        keepReadingPlace(work, sourceKey, { ...place, atEnd: places.isAtEnd(place), open });
      }
    };
  }, [places, work]);
  const { opensAt, fresh } = options;
  const go = usePlaceUntilFresh({ places, scrollRef, opensAt, fresh });
  useEndShown({ places, scrollRef, fresh });

  useLayoutEffect(() => {
    if (jump === null) {
      return;
    }
    endFeedJump(jump);
    const { rows, toggles, focus } = latest.current;
    const row = rows.find((candidate) => holdsEntry(candidate, jump.entryId));
    if (row === undefined) {
      return;
    }
    const isStillThere = landed.current !== null && places.isNear(landed.current);
    const here = places.current();
    setRead((known) => (known !== null && isStillThere ? known : here));
    if (row.kind === 'item' && row.assignment) {
      toggles.show(assignmentToggleOf(jump.entryId));
    }
    landed.current = { rowKey: row.key, offset: -SPACE_ABOVE };
    go(landed.current);
    focus(row.key);
  }, [go, jump, places]);

  if (read === null || places.isNear(read)) {
    return null;
  }
  return {
    label: BACK_LABEL,
    toEnd: places.isAtEnd(read),
    onReturn: () => {
      landed.current = null;
      setRead(null);
      go(read);
      const key = focusableKey(options.rows, read.rowKey);
      if (key !== null) {
        options.focus(key);
      }
    },
  };
};
