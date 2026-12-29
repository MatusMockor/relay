import { compareChatTs, type ChatTs } from '@relay/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { showToast } from '../../../state/toast-store';
import type { ConversationEntry } from '../entries/conversation-entries';
import type { MessageTarget } from '../state/message-target';
import { useSettledReveal } from './use-settled-reveal';

export const MARK_MS = 2_400;
export const MISSING_MESSAGE = 'Správu sa nepodarilo nájsť, mohla byť vymazaná.';

export interface MessageListTarget extends MessageTarget {
  readonly settled: boolean;
}

interface TargetMessageOptions {
  readonly entries: readonly ConversationEntry[];
  readonly target: MessageListTarget | null;
  readonly reveal: (index: number) => void;
  readonly focus: (key: string) => void;
}

const indexOf = (entries: readonly ConversationEntry[], ts: ChatTs): number =>
  entries.findIndex((entry) => entry.kind === 'message' && entry.message.ts === ts);

const nearestIndex = (entries: readonly ConversationEntry[], ts: ChatTs): number =>
  entries.findLastIndex(
    (entry) => entry.kind === 'message' && compareChatTs(entry.message.ts, ts) <= 0,
  );

export const useTargetMessage = (options: TargetMessageOptions): string | null => {
  const { entries, target } = options;
  const handled = useRef<number | null>(null);
  const [marked, setMarked] = useState<string | null>(null);
  const index = target === null ? -1 : indexOf(entries, target.ts);
  const latest = useRef(options);
  latest.current = { ...options, reveal: useSettledReveal(index, options.reveal) };
  const ready = target !== null && (index >= 0 || target.settled);
  const serial = target?.serial ?? null;
  useLayoutEffect(() => {
    const { entries: listed, target: wanted, reveal, focus } = latest.current;
    if (!ready || wanted === null || handled.current === serial) {
      return;
    }
    handled.current = serial;
    const found = listed[indexOf(listed, wanted.ts)];
    if (found === undefined) {
      showToast(MISSING_MESSAGE);
      reveal(Math.max(0, nearestIndex(listed, wanted.ts)));
      return;
    }
    reveal(listed.indexOf(found));
    focus(found.key);
    setMarked(found.key);
  }, [ready, serial]);
  useEffect(() => {
    if (marked === null) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setMarked(null);
    }, MARK_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [marked, serial]);
  return marked;
};
