import { refreshFailed, type RefreshStep } from './refresh-step';

export interface RefreshDeadline {
  readonly expired: AbortSignal;
  readonly budgetMs: number;
}

export const withinDeadline = (
  { expired, budgetMs }: RefreshDeadline,
  work: (stopped: AbortSignal) => Promise<RefreshStep>,
): Promise<RefreshStep> => {
  if (expired.aborted) {
    return Promise.resolve(refreshFailed('expired'));
  }
  if (budgetMs <= 0) {
    return Promise.resolve(refreshFailed('timeout'));
  }
  const stop = new AbortController();
  return new Promise<RefreshStep>((resolve) => {
    const settle = (step: RefreshStep): void => {
      if (stop.signal.aborted) {
        return;
      }
      stop.abort();
      clearTimeout(timer);
      expired.removeEventListener('abort', onExpired);
      resolve(step);
    };
    const onExpired = (): void => {
      settle(refreshFailed('expired'));
    };
    const timer = setTimeout(() => {
      settle(refreshFailed('timeout'));
    }, budgetMs);
    expired.addEventListener('abort', onExpired);
    void work(stop.signal).then(settle, () => {
      settle(refreshFailed('error'));
    });
  });
};
