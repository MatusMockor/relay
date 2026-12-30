import type { Timers } from '../platform/timers';

export const settleWithin = (
  work: Promise<unknown>,
  limitMs: number,
  timers: Timers,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = timers.after(limitMs, resolve);
    work.then(
      () => {
        timer.cancel();
        resolve();
      },
      (error: unknown) => {
        timer.cancel();
        reject(error instanceof Error ? error : new Error('Chat work failed', { cause: error }));
      },
    );
  });
