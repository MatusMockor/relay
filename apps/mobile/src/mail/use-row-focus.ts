import type { ThreadId, ThreadSummary } from '@relay/shared';
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { isUsingPointer } from '../shell/pressed-control';

export interface RowFocus {
  readonly list: RefObject<HTMLUListElement | null>;
  readonly status: RefObject<HTMLParagraphElement | null>;
  readonly rowProps: (id: ThreadId) => {
    readonly onFocus: () => void;
    readonly onBlur: () => void;
  };
}

const neighbourIndex = (
  id: ThreadId,
  before: readonly ThreadSummary[],
  after: readonly ThreadSummary[],
): number => {
  const index = before.findIndex((thread) => thread.id === id);
  const candidates = [...before.slice(index + 1), ...before.slice(0, index).reverse()];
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

export const useRowFocus = (items: readonly ThreadSummary[]): RowFocus => {
  const list = useRef<HTMLUListElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const focused = useRef<ThreadId | null>(null);
  const shown = useRef(items);
  useLayoutEffect(() => {
    const before = shown.current;
    const id = focused.current;
    shown.current = items;
    if (id === null || items.some((thread) => thread.id === id)) {
      return;
    }
    focused.current = null;
    if (isUsingPointer() || document.activeElement !== document.body) {
      return;
    }
    const row = list.current?.children[neighbourIndex(id, before, items)];
    const control = row?.querySelector('button') ?? null;
    if (control !== null) {
      control.focus();
      return;
    }
    focusText(status.current ?? list.current);
  }, [items]);
  return {
    list,
    status,
    rowProps: (id) => ({
      onFocus: () => {
        focused.current = id;
      },
      onBlur: () => {
        focused.current = null;
      },
    }),
  };
};
