import { type KeyboardEvent, type RefObject, useCallback, useLayoutEffect, useRef } from 'react';

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

const targetOf = (key: string, keys: readonly string[], current: string): string | undefined => {
  if (key === 'Home') {
    return keys[0];
  }
  if (key === 'End') {
    return keys.at(-1);
  }
  const step = STEPS[key];
  if (step === undefined) {
    return undefined;
  }
  return keys[Math.min(Math.max(keys.indexOf(current) + step, 0), keys.length - 1)];
};

export const hasModifier = (event: KeyboardEvent): boolean =>
  event.metaKey || event.ctrlKey || event.altKey;

export interface FeedFocusOptions {
  readonly keys: readonly string[];
  readonly active: string | null;
  readonly setActive: (key: string) => void;
  readonly container: RefObject<HTMLElement | null>;
  readonly reveal: (key: string) => void;
}

export interface FeedFocus {
  readonly tabStop: string | null;
  readonly onKey: (event: KeyboardEvent, current: string) => void;
  readonly focus: (key: string) => void;
}

export const useFeedFocus = (options: FeedFocusOptions): FeedFocus => {
  const latest = useRef(options);
  latest.current = options;
  const { keys, container, active } = options;
  const pending = useRef<string | null>(null);
  const tabStop = active !== null && keys.includes(active) ? active : (keys.at(-1) ?? null);
  useLayoutEffect(() => {
    const key = pending.current;
    if (key === null) {
      return;
    }
    const target = [
      ...(container.current?.querySelectorAll<HTMLElement>('[data-message]') ?? []),
    ].find((element) => element.dataset.message === key);
    if (target === undefined) {
      return;
    }
    pending.current = null;
    target.focus({ preventScroll: true });
  });
  const onKey = useCallback((event: KeyboardEvent, current: string) => {
    if (hasModifier(event)) {
      return;
    }
    const { keys: all, setActive, reveal } = latest.current;
    const target = targetOf(event.key, all, current);
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    pending.current = target;
    setActive(target);
    reveal(target);
  }, []);
  const focus = useCallback((key: string) => {
    pending.current = key;
    latest.current.setActive(key);
  }, []);
  return { tabStop, onKey, focus };
};
