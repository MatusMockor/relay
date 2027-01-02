import { plural } from '@relay/client';
import type { AgentWorkStep } from '@relay/shared';

export interface StepSummary {
  readonly state: AgentWorkStep['state'];
  readonly label: string;
  readonly hasMore: boolean;
}

const stateOf = (steps: readonly AgentWorkStep[]): AgentWorkStep['state'] => {
  if (steps.some(({ state }) => state === 'running')) {
    return 'running';
  }
  return steps.some(({ state }) => state === 'failed') ? 'failed' : 'done';
};

const countLabel = (steps: readonly AgentWorkStep[]): string => {
  const failed = steps.filter(({ state }) => state === 'failed').length;
  const all = `${String(steps.length)} ${plural(steps.length, 'krok', 'kroky', 'krokov')}`;
  return failed === 0
    ? all
    : `${all}, ${String(failed)} ${plural(failed, 'zlyhal', 'zlyhali', 'zlyhalo')}`;
};

const labelOf = (steps: readonly AgentWorkStep[], state: AgentWorkStep['state']): string => {
  const [only, ...others] = steps;
  if (state === 'running') {
    return 'Pracuje';
  }
  if (only === undefined || others.length > 0) {
    return countLabel(steps);
  }
  return state === 'failed' ? `${only.label} - nepodarilo sa` : only.label;
};

export const summaryOf = (steps: readonly AgentWorkStep[]): StepSummary => {
  const state = stateOf(steps);
  return {
    state,
    label: labelOf(steps, state),
    hasMore: steps.length > 1 || state === 'running' || steps.some(({ detail }) => detail !== null),
  };
};
