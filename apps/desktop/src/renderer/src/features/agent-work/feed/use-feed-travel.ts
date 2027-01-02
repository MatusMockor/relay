import { useLayoutEffect, useRef } from 'react';
import { useOpenedWork } from '../work-context';
import { endFeedJump, useFeedJump } from './feed-jump';
import type { WorkRow } from './feed-rows';

const holdsEntry = (row: WorkRow, entryId: string): boolean =>
  row.kind === 'item' &&
  (row.content?.id === entryId || row.steps.some(({ id }) => id === entryId));

export interface FeedTravelOptions {
  readonly rows: readonly WorkRow[];
  readonly reveal: (index: number) => void;
  readonly focus: (key: string) => void;
}

export const useFeedTravel = (options: FeedTravelOptions): void => {
  const { work } = useOpenedWork();
  const jump = useFeedJump(work);
  const latest = useRef(options);
  latest.current = options;
  useLayoutEffect(() => {
    if (jump === null) {
      return;
    }
    const { rows, reveal, focus } = latest.current;
    const index = rows.findIndex((row) => holdsEntry(row, jump.entryId));
    const row = rows[index];
    endFeedJump(jump);
    if (row !== undefined) {
      reveal(index);
      focus(row.key);
    }
  }, [jump]);
};
