import type { MobileSession } from '../session/mobile-session';
import { withinDeadline } from './refresh-deadline';
import type { RefreshStep } from './refresh-step';
import { refreshSteps } from './refresh-steps';

export type BackgroundRefreshOutcome = 'success' | 'failed';

export interface BackgroundRefreshInput {
  readonly acquire: () => MobileSession;
  readonly expired: AbortSignal;
  readonly budgetMs: number;
  readonly log: (line: string) => void;
}

const outcomeOf = (step: RefreshStep): string => (step.ok ? 'success' : `failed (${step.reason})`);

export const runBackgroundRefresh = async (
  input: BackgroundRefreshInput,
): Promise<BackgroundRefreshOutcome> => {
  const step = await withinDeadline(input, (stopped) => refreshSteps(input.acquire, stopped));
  input.log(`relay-background-refresh finished: ${outcomeOf(step)}`);
  return step.ok ? 'success' : 'failed';
};
