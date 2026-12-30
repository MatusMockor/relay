import { defaultRangeExtractor, type Range, useVirtualizer } from '@tanstack/react-virtual';
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { ConversationEntry } from '../entries/conversation-entries';
import { useStayAtEnd } from './use-stay-at-end';

export const END_THRESHOLD = 60;
const OVERSCAN = 8;
const PADDING_START = 18;
export const PADDING_END = 14;
const LINE_ESTIMATE = 34;
const MESSAGE_ESTIMATE = 62;
const GROUPED_ESTIMATE = 28;
const FALLBACK_HEIGHT = 600;

const estimateOf = (entry: ConversationEntry | undefined): number => {
  if (entry?.kind !== 'message') {
    return LINE_ESTIMATE;
  }
  return entry.grouped ? GROUPED_ESTIMATE : MESSAGE_ESTIMATE;
};

const lastMessageOf = (entries: readonly ConversationEntry[]) => {
  const last = entries.at(-1);
  return last?.kind === 'message' ? last.message : null;
};

export const useMessageVirtualizer = (
  entries: readonly ConversationEntry[],
  pinned: readonly (string | null)[],
  opensOnTarget: boolean,
) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const getItemKey = useCallback(
    (index: number) => entries[index]?.key ?? String(index),
    [entries],
  );
  const estimateSize = useCallback((index: number) => estimateOf(entries[index]), [entries]);
  const rangeExtractor = (range: Range): number[] => {
    const kept = pinned
      .map((key) => entries.findIndex((entry) => entry.key === key))
      .filter((index) => index >= 0);
    return [...new Set([...defaultRangeExtractor(range), ...kept])].sort((a, b) => a - b);
  };
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: entries.length,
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
  const opening = useRef(entries.findIndex((entry) => entry.kind === 'unread'));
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
  const last = lastMessageOf(entries);
  const seen = useRef(last?.id ?? null);
  useLayoutEffect(() => {
    if (last === null || seen.current === last.id) {
      return;
    }
    seen.current = last.id;
    if (last.isOwn) {
      virtualizer.scrollToEnd();
    }
  }, [last, virtualizer]);
  return { scrollRef, virtualizer };
};
