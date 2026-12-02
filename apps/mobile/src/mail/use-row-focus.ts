import type { ThreadId, ThreadSummary } from '@relay/shared';
import { type FocusEvent, type RefObject, useLayoutEffect, useRef } from 'react';
import { isUsingPointer } from '../shell/pressed-control';
import { useMobileUi } from '../state/mobile-ui-store';

interface FocusedRow {
  readonly id: ThreadId;
  readonly control: Element;
}

export interface RowFocus {
  readonly status: RefObject<HTMLParagraphElement | null>;
  readonly rowProps: (id: ThreadId) => {
    readonly onFocus: (event: FocusEvent) => void;
    readonly onBlur: () => void;
  };
}

const neighbourIndex = (
  id: ThreadId,
  before: readonly ThreadSummary[],
  after: readonly ThreadSummary[],
): number => {
  const index = before.findIndex((thread) => thread.id === id);
  const candidates = [...before.slice(index), ...before.slice(0, index).reverse()];
  const indexes = candidates.map((candidate) => after.findIndex(({ id }) => id === candidate.id));
  return indexes.find((position) => position !== -1) ?? -1;
};

const focusText = (element: HTMLElement | null): void => {
  if (element === null) {
    return;
  }
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
};

export const useRowFocus = (
  items: readonly ThreadSummary[],
  scroller: RefObject<HTMLElement | null>,
): RowFocus => {
  const status = useRef<HTMLParagraphElement>(null);
  const focused = useRef<FocusedRow | null>(null);
  const shown = useRef(items);
  const covered = useMobileUi((state) => state.opened !== null);
  const wasCovered = useRef(covered);
  useLayoutEffect(() => {
    if (covered) {
      wasCovered.current = true;
      return;
    }
    const uncovered = wasCovered.current;
    const before = shown.current;
    const row = focused.current;
    wasCovered.current = false;
    shown.current = items;
    if (row === null) {
      return;
    }
    const kept = row.control.isConnected && items.some(({ id }) => id === row.id);
    if (kept && !uncovered) {
      return;
    }
    focused.current = null;
    if (isUsingPointer() || document.activeElement !== document.body) {
      return;
    }
    const rows = scroller.current?.querySelectorAll<HTMLElement>('li .m-row');
    const next = rows?.[neighbourIndex(row.id, before, items)];
    if (next !== undefined) {
      next.focus();
      return;
    }
    focusText(status.current ?? scroller.current?.querySelector('ul') ?? scroller.current);
  }, [items, covered, scroller]);
  return {
    status,
    rowProps: (id) => ({
      onFocus: ({ target }) => {
        focused.current = { id, control: target };
      },
      onBlur: () => {
        if (covered) {
          return;
        }
        focused.current = null;
      },
    }),
  };
};
