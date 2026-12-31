import type { AgentRun } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { setUi } from '../../state/ui-store';
import { handleListKey, isForeignKey, type ListStep } from '../keyboard/list-keys';
import { runKeyOf } from './run-key';

export interface AgentKeysInput {
  readonly runs: readonly AgentRun[];
  readonly selected: AgentRun | null;
  readonly onOpen: (run: AgentRun) => void;
}

const move = ({ runs, selected }: AgentKeysInput, step: ListStep): void => {
  const index = selected === null ? -step : runs.indexOf(selected);
  const next = runs[Math.max(0, Math.min(runs.length - 1, index + step))];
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
      if (runs.length === 0 || isForeignKey(event)) {
        return;
      }
      handleListKey(event, {
        onStep: (step) => {
          move(latest.current, step);
        },
        onOpen:
          selected === null
            ? null
            : () => {
                onOpen(selected);
              },
      });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
};
