import { type RefObject, useEffect, useRef } from 'react';
import type { ChatTurn } from './chat-store';

const END_TOLERANCE = 24;

const isAtEnd = (element: HTMLElement): boolean =>
  element.scrollHeight - element.scrollTop - element.clientHeight <= END_TOLERANCE;

export const useStickToEnd = (
  log: RefObject<HTMLElement | null>,
  turns: readonly ChatTurn[],
): void => {
  const pinned = useRef(true);
  const lastTurn = useRef<number | undefined>(undefined);
  useEffect(() => {
    const element = log.current;
    const follow = () => {
      if (element !== null) {
        pinned.current = isAtEnd(element);
      }
    };
    element?.addEventListener('scroll', follow);
    return () => {
      element?.removeEventListener('scroll', follow);
    };
  }, [log]);
  useEffect(() => {
    const element = log.current;
    const last = turns.at(-1)?.id;
    const added = last !== lastTurn.current;
    lastTurn.current = last;
    if (element === null || (!added && !pinned.current)) {
      return;
    }
    element.scrollTop = element.scrollHeight;
    pinned.current = true;
  }, [log, turns]);
};
