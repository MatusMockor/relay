import { type RefObject, useLayoutEffect, useRef } from 'react';
import { scrollOptionIntoView } from '../search/use-active-option-scroll';

interface RowPlace {
  readonly id: string;
  readonly top: number;
}

const isInView = ({ top }: RowPlace, { scrollTop, clientHeight }: HTMLElement): boolean =>
  top >= scrollTop && top < scrollTop + clientHeight;

export const useRowKeptInView = (
  boxRef: RefObject<HTMLElement | null>,
  rowId: string | undefined,
): void => {
  const known = useRef<RowPlace | null>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const row = rowId === undefined ? null : document.getElementById(rowId);
    if (box === null || row === null || rowId === undefined) {
      known.current = null;
      return;
    }
    const before = known.current;
    const place = { id: rowId, top: row.offsetTop };
    known.current = place;
    if (before?.id === rowId && isInView(before, box) && !isInView(place, box)) {
      scrollOptionIntoView(rowId);
    }
  });
};
