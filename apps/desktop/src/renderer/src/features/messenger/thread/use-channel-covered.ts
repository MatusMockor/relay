import type { ChatTs } from '@relay/shared';
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

const isCovered = (channel: Element): boolean => {
  const thread = channel.nextElementSibling;
  if (thread === null) {
    return false;
  }
  const back = channel.getBoundingClientRect();
  const front = thread.getBoundingClientRect();
  return front.width > 0 && front.left <= back.left && front.right >= back.right;
};

export interface ChannelCover {
  readonly channel: RefObject<HTMLElement | null>;
  readonly covered: boolean;
}

export const useChannelCovered = (threadTs: ChatTs | null): ChannelCover => {
  const channel = useRef<HTMLElement>(null);
  const [covered, setCovered] = useState(false);
  useLayoutEffect(() => {
    const element = channel.current;
    if (element === null) {
      return undefined;
    }
    const measure = () => {
      setCovered(isCovered(element));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [threadTs]);
  return { channel, covered };
};
