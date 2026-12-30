import { hasOpenLayer } from '@relay/ui';
import { useEffect, useRef } from 'react';
import { setUi, useUiStore } from '../../state/ui-store';
import { isControlTarget, isInRightPanel } from '../keyboard/focus-target';
import { isTyping } from '../keyboard/key-handlers';
import type { NextItem } from './next-item';
import { steppedNextKey } from './next-selection';

const STEPS: Readonly<Partial<Record<string, 1 | -1>>> = {
  ArrowDown: 1,
  j: 1,
  ArrowUp: -1,
  k: -1,
};
const OPEN_KEYS: ReadonlySet<string> = new Set(['Enter', 'o']);
const CHORD_KEY = 'g';
const CHORD_WINDOW_MS = 1_500;

export interface NextKeysInput {
  readonly items: readonly NextItem[];
  readonly selected: string | null;
  readonly onOpen: (item: NextItem) => void;
}

const isForeign = (event: KeyboardEvent): boolean =>
  event.defaultPrevented ||
  event.metaKey ||
  event.ctrlKey ||
  event.altKey ||
  event.shiftKey ||
  hasOpenLayer() ||
  isTyping(event.target);

const currentKey = ({ items, selected }: NextKeysInput): string | null => {
  const { nextKey } = useUiStore.getState();
  return items.some(({ key }) => key === nextKey) ? nextKey : selected;
};

const handle = (event: KeyboardEvent, input: NextKeysInput): void => {
  const { items, onOpen } = input;
  const step = STEPS[event.key];
  const key = currentKey(input);
  if (isInRightPanel(event.target)) {
    return;
  }
  if (step !== undefined) {
    event.preventDefault();
    setUi({
      nextKey: steppedNextKey(
        key,
        items.map((item) => item.key),
        step,
      ),
    });
    return;
  }
  const item = items.find((candidate) => candidate.key === key);
  if (!OPEN_KEYS.has(event.key) || item === undefined || isControlTarget(event.target)) {
    return;
  }
  event.preventDefault();
  if (!event.repeat) {
    onOpen(item);
  }
};

export const useNextKeys = (input: NextKeysInput): void => {
  const latest = useRef(input);
  latest.current = input;
  const chordAt = useRef(0);
  useEffect(() => {
    const { body } = document;
    const onKey = (event: KeyboardEvent) => {
      if (isForeign(event)) {
        return;
      }
      const inChord = Date.now() - chordAt.current < CHORD_WINDOW_MS;
      chordAt.current = !inChord && event.key === CHORD_KEY ? Date.now() : 0;
      if (inChord || latest.current.items.length === 0) {
        return;
      }
      handle(event, latest.current);
    };
    body.addEventListener('keydown', onKey);
    return () => {
      body.removeEventListener('keydown', onKey);
    };
  }, []);
};
