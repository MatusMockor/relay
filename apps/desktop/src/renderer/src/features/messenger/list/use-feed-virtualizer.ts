import { defaultRangeExtractor, type Range, useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { useStayAtEnd } from './use-stay-at-end';

export const END_THRESHOLD = 60;
const OVERSCAN = 8;
const PADDING_START = 18;
export const PADDING_END = 14;
const FALLBACK_HEIGHT = 600;

export interface FeedRow {
  readonly key: string;
}

export interface LastFeedMessage {
  readonly id: string;
  readonly isOwn: boolean;
}

export interface FeedVirtualizerOptions<Row extends FeedRow> {
  readonly rows: readonly Row[];
  readonly estimate: (row: Row | undefined) => number;
  readonly pinned: readonly (string | null)[];
  readonly opensOnTarget?: boolean;
  readonly openAt?: number;
  readonly last: LastFeedMessage | null;
}

export const useFeedVirtualizer = <Row extends FeedRow>({
  rows,
  estimate,
  pinned,
  opensOnTarget = false,
  openAt = -1,
  last,
}: FeedVirtualizerOptions<Row>) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const getItemKey = useCallback((index: number) => rows[index]?.key ?? String(index), [rows]);
  const estimateSize = useCallback((index: number) => estimate(rows[index]), [estimate, rows]);
  const rangeExtractor = (range: Range): number[] => {
    const kept = pinned
      .map((key) => rows.findIndex((row) => row.key === key))
      .filter((index) => index >= 0);
    return [...new Set([...defaultRangeExtractor(range), ...kept])].sort((a, b) => a - b);
  };
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize,
    getItemKey,
    rangeExtractor,
    overscan: OVERSCAN,
    paddingStart: PADDING_START,
    paddingEnd: PADDING_END,
    scrollPaddingStart: PADDING_START,
    scrollPaddingEnd: PADDING_END,
    anchorTo: 'end',
    followOnAppend: true,
    scrollEndThreshold: END_THRESHOLD,
    initialRect: { width: 0, height: FALLBACK_HEIGHT },
  });
  const opening = useRef(openAt);
  const targeted = useRef(opensOnTarget);
  useLayoutEffect(() => {
    if (targeted.current) {
      return;
    }
    if (opening.current > 0) {
      virtualizer.scrollToIndex(opening.current, { align: 'start' });
      return;
    }
    virtualizer.scrollToEnd();
  }, [virtualizer]);
  useStayAtEnd(scrollRef, END_THRESHOLD);
  const lastId = last?.id ?? null;
  const lastIsOwn = last?.isOwn ?? false;
  const seen = useRef(lastId);
  useLayoutEffect(() => {
    if (lastId === null || seen.current === lastId) {
      return;
    }
    seen.current = lastId;
    if (lastIsOwn) {
      virtualizer.scrollToEnd();
    }
  }, [lastId, lastIsOwn, virtualizer]);
  return { scrollRef, virtualizer, items: virtualizer.getVirtualItems() };
};

export type FeedView = ReturnType<typeof useFeedVirtualizer>;
