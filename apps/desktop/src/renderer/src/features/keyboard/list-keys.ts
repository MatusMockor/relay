import { hasOpenLayer } from '@relay/ui';
import { isControlTarget, isInRightPanel } from './focus-target';
import { isTyping } from './key-handlers';

export type ListStep = 1 | -1;

export interface ListKeyActions {
  readonly onStep: (step: ListStep) => void;
  readonly onOpen: (() => void) | null;
}

const STEPS: Readonly<Partial<Record<string, ListStep>>> = {
  ArrowDown: 1,
  j: 1,
  ArrowUp: -1,
  k: -1,
};
const OPEN_KEYS: ReadonlySet<string> = new Set(['Enter', 'o']);

export const isForeignKey = (event: KeyboardEvent): boolean =>
  event.defaultPrevented ||
  event.metaKey ||
  event.ctrlKey ||
  event.altKey ||
  event.shiftKey ||
  hasOpenLayer() ||
  isTyping(event.target);

export const handleListKey = (event: KeyboardEvent, { onStep, onOpen }: ListKeyActions): void => {
  if (isInRightPanel(event.target)) {
    return;
  }
  const step = STEPS[event.key];
  if (step !== undefined) {
    event.preventDefault();
    onStep(step);
    return;
  }
  if (!OPEN_KEYS.has(event.key) || onOpen === null || isControlTarget(event.target)) {
    return;
  }
  event.preventDefault();
  if (!event.repeat) {
    onOpen();
  }
};
