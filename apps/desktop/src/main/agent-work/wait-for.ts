import type { TimerHandle, Timers } from '@relay/local-runtime';

export const waitFor = (
  wake: AbortSignal,
  delayMs: number | null,
  timers: Timers,
): Promise<void> => {
  if (wake.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let timer: TimerHandle | null = null;
    const finish = (): void => {
      timer?.cancel();
      wake.removeEventListener('abort', finish);
      resolve();
    };
    wake.addEventListener('abort', finish, { once: true });
    timer = delayMs === null ? null : timers.after(delayMs, finish);
  });
};
