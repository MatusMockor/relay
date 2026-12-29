import { type observeElementRect, useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useRef, useState } from 'react';
import {
  type EmojiLayout,
  HEADING_SIZE,
  moveCursor,
  revealOffset,
  rowHasCell,
  rowSize,
  sectionAt,
  sectionStart,
  VIEWPORT_HEIGHT,
} from './emoji-layout';
import type { EmojiSectionId } from './emoji-sections';

const OVERSCAN = 4;

const observeFixedHeight: typeof observeElementRect = (_instance, report) => {
  report({ width: 0, height: VIEWPORT_HEIGHT });
  return undefined;
};

export const useEmojiGrid = (layout: EmojiLayout) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [requested, setCursor] = useState(0);
  const cursor = Math.max(0, Math.min(requested, layout.options.length - 1));
  const estimateSize = useCallback((index: number) => rowSize(layout.rows[index]), [layout]);
  const getItemKey = useCallback(
    (index: number) => {
      const row = layout.rows[index];
      return row === undefined ? index : `${row.section}:${row.kind}:${row.top}`;
    },
    [layout],
  );
  const virtualizer = useVirtualizer<HTMLDivElement, Element>({
    count: layout.rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize,
    getItemKey,
    overscan: OVERSCAN,
    useFlushSync: false,
    observeElementRect: observeFixedHeight,
  });
  const scrollTo = (top: number) => {
    scrollRef.current?.scrollTo({ top });
  };
  const move = (key: string): boolean => {
    const target = moveCursor(layout, cursor, key);
    if (target === null) {
      return false;
    }
    setCursor(target);
    scrollTo(revealOffset(layout, target, scrollRef.current?.scrollTop ?? 0));
    return true;
  };
  const reset = () => {
    setCursor(0);
    scrollTo(0);
  };
  const jumpTo = (target: EmojiLayout, section: EmojiSectionId) => {
    const start = sectionStart(target, section);
    if (start === undefined) {
      return;
    }
    setCursor(start.first);
    scrollTo(start.top - HEADING_SIZE);
  };
  const items = virtualizer.getVirtualItems();
  const cursorVisible = items.some(({ index }) => rowHasCell(layout.rows[index], cursor));
  return {
    scrollRef,
    cursor,
    setCursor,
    move,
    reset,
    jumpTo,
    height: virtualizer.getTotalSize(),
    items,
    cursorVisible,
    section: sectionAt(layout, virtualizer.scrollOffset ?? 0),
  };
};
