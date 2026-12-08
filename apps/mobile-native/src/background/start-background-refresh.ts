import type { MobileSession } from '../session/mobile-session';
import type { RefreshTaskApi } from './refresh-task-api';
import { type BackgroundRefreshOutcome, runBackgroundRefresh } from './run-background-refresh';

export interface BackgroundRefreshStart {
  readonly api: RefreshTaskApi;
  readonly acquire: () => MobileSession;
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
  const run = (id: string): void => {
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    const expiry = new AbortController();
    expiries.set(id, expiry);
    void runBackgroundRefresh({
      acquire: input.acquire,
      expired: expiry.signal,
      budgetMs: input.budgetMs,
      log: input.log,
    })
      .catch((): BackgroundRefreshOutcome => 'failed')
      .then((outcome) => finish(id, outcome));
  };
  const stopStarted = api.onStarted(run);
  const stopExpired = api.onExpired((id) => {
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
