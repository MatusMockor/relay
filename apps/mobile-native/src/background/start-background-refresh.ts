import type { SessionHold } from '../session/session-owner';
import type { RefreshTaskApi, StartedRefresh } from './refresh-task-api';
import { type BackgroundRefreshOutcome, runBackgroundRefresh } from './run-background-refresh';

export interface BackgroundRefreshStart {
  readonly api: RefreshTaskApi;
  readonly hold: (stopped: AbortSignal) => Promise<SessionHold>;
  readonly budgetMs: number;
  readonly log: (line: string) => void;
}

export const startBackgroundRefresh = (input: BackgroundRefreshStart): (() => void) => {
  const { api } = input;
  const seen = new Set<string>();
  const expiries = new Map<string, AbortController>();
  const finish = (id: string, outcome: BackgroundRefreshOutcome): Promise<void> => {
    expiries.delete(id);
    return api.finish(id, outcome === 'success').then(
      () => undefined,
      () => undefined,
    );
  };
  const run = ({ id, elapsedMs }: StartedRefresh): void => {
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    const expiry = new AbortController();
    expiries.set(id, expiry);
    void runBackgroundRefresh({
      hold: input.hold,
      expired: expiry.signal,
      budgetMs: Math.max(0, input.budgetMs - elapsedMs),
      log: input.log,
    })
      .catch((): BackgroundRefreshOutcome => 'failed')
      .then((outcome) => finish(id, outcome));
  };
  const stopStarted = api.onStarted(run);
  const stopExpired = api.onExpired((id) => {
    seen.add(id);
    expiries.get(id)?.abort();
  });
  const pending = api.takePending();
  if (pending !== null) {
    run(pending);
  }
  return () => {
    stopStarted();
    stopExpired();
  };
};
