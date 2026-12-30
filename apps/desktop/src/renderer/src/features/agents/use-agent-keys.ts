import type { AgentRun } from '@relay/shared';
import { hasOpenLayer } from '@relay/ui';
import { useEffect, useRef } from 'react';
import { setUi } from '../../state/ui-store';
import { isControlTarget } from '../keyboard/focus-target';
import { isTyping } from '../keyboard/key-handlers';
import { runKeyOf } from './run-key';

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 };
const OPEN_KEYS: ReadonlySet<string> = new Set(['Enter', 'o']);

export interface AgentKeysInput {
  readonly runs: readonly AgentRun[];
  readonly selected: AgentRun | null;
  readonly onOpen: (run: AgentRun) => void;
}

const isForeign = (event: KeyboardEvent): boolean =>
  event.defaultPrevented ||
  event.metaKey ||
  event.ctrlKey ||
  event.altKey ||
  event.shiftKey ||
  hasOpenLayer() ||
  isTyping(event.target);

const step = ({ runs, selected }: AgentKeysInput, delta: number): void => {
  const index = selected === null ? -delta : runs.indexOf(selected);
  const next = runs[Math.max(0, Math.min(runs.length - 1, index + delta))];
  if (next !== undefined) {
    setUi({ agentRunKey: runKeyOf(next) });
  }
};

export const useAgentKeys = (input: AgentKeysInput): void => {
  const latest = useRef(input);
  latest.current = input;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { runs, selected, onOpen } = latest.current;
      if (runs.length === 0 || isForeign(event)) {
        return;
      }
      const delta = STEPS[event.key];
      if (delta !== undefined) {
        event.preventDefault();
        step(latest.current, delta);
        return;
      }
      if (!OPEN_KEYS.has(event.key) || selected === null || isControlTarget(event.target)) {
        return;
      }
      event.preventDefault();
      onOpen(selected);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
};
