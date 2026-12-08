import type { MobileSession } from '../session/mobile-session';
import type { SessionHold } from '../session/session-owner';
import { withinDeadline } from './refresh-deadline';
import type { RefreshStep } from './refresh-step';
import { refreshSteps } from './refresh-steps';

export type BackgroundRefreshOutcome = 'success' | 'failed';

export interface BackgroundRefreshInput {
  readonly hold: (stopped: AbortSignal) => Promise<SessionHold>;
  readonly expired: AbortSignal;
  readonly budgetMs: number;
  readonly log: (line: string) => void;
}

const outcomeOf = (step: RefreshStep): string => (step.ok ? 'success' : `failed (${step.reason})`);

export const runBackgroundRefresh = async (
  input: BackgroundRefreshInput,
): Promise<BackgroundRefreshOutcome> => {
  const holds: SessionHold[] = [];
  let finished = false;
  const acquire = async (stopped: AbortSignal): Promise<MobileSession> => {
    const hold = await input.hold(stopped);
    if (finished) {
      hold.release();
      return hold.session;
    }
    holds.push(hold);
    return hold.session;
  };
  try {
    const step = await withinDeadline(input, (stopped) => refreshSteps(acquire, stopped));
    input.log(`relay-background-refresh finished: ${outcomeOf(step)}`);
    return step.ok ? 'success' : 'failed';
  } finally {
    finished = true;
    holds.forEach((hold) => {
      hold.release();
    });
  }
};
