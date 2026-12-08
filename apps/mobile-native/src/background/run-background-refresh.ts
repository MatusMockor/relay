import type { MobileSession } from '../session/mobile-session';
import type { SessionHold } from '../session/session-owner';
import { withinDeadline } from './refresh-deadline';
import type { RefreshStep } from './refresh-step';
import { refreshSteps } from './refresh-steps';

export type BackgroundRefreshOutcome = 'success' | 'failed';

export interface BackgroundRefreshInput {
  readonly hold: () => SessionHold;
  readonly expired: AbortSignal;
  readonly budgetMs: number;
  readonly log: (line: string) => void;
}

const outcomeOf = (step: RefreshStep): string => (step.ok ? 'success' : `failed (${step.reason})`);

export const runBackgroundRefresh = async (
  input: BackgroundRefreshInput,
): Promise<BackgroundRefreshOutcome> => {
  const holds: SessionHold[] = [];
  const acquire = (): MobileSession => {
    const hold = input.hold();
    holds.push(hold);
    return hold.session;
  };
  try {
    const step = await withinDeadline(input, (stopped) => refreshSteps(acquire, stopped));
    input.log(`relay-background-refresh finished: ${outcomeOf(step)}`);
    return step.ok ? 'success' : 'failed';
  } finally {
    holds.forEach((hold) => {
      hold.release();
    });
  }
};
