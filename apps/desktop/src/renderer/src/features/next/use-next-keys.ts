import { useEffect, useRef } from 'react';
import { setUi, useUiStore } from '../../state/ui-store';
import { handleListKey, isForeignKey } from '../keyboard/list-keys';
import type { NextItem } from './next-item';
import { steppedNextKey } from './next-selection';

const CHORD_KEY = 'g';
const CHORD_WINDOW_MS = 1_500;

export interface NextKeysInput {
  readonly items: readonly NextItem[];
  readonly selected: string | null;
  readonly onOpen: (item: NextItem) => void;
}

const currentKey = ({ items, selected }: NextKeysInput): string | null => {
  const { nextKey } = useUiStore.getState();
  return items.some(({ key }) => key === nextKey) ? nextKey : selected;
};

const handle = (event: KeyboardEvent, input: NextKeysInput): void => {
  const { items, onOpen } = input;
  const key = currentKey(input);
  const item = items.find((candidate) => candidate.key === key);
  handleListKey(event, {
    onStep: (step) => {
      setUi({
        nextKey: steppedNextKey(
          key,
          items.map((candidate) => candidate.key),
          step,
        ),
      });
    },
    onOpen:
      item === undefined
        ? null
        : () => {
            onOpen(item);
          },
  });
};

export const useNextKeys = (input: NextKeysInput): void => {
  const latest = useRef(input);
  latest.current = input;
  const chordAt = useRef(0);
  useEffect(() => {
    const { body } = document;
    const onKey = (event: KeyboardEvent) => {
      if (isForeignKey(event)) {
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
