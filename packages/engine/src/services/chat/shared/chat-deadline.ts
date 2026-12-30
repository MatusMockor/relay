import type { ChatTimers } from './chat-timers';

export const answerWithin = <Result>(
  work: Promise<Result>,
  limitMs: number,
  timers: ChatTimers,
): Promise<Result | null> =>
  new Promise((resolve, reject) => {
    const timer = timers.after(limitMs, () => {
      resolve(null);
    });
    work
      .finally(() => {
        timer.cancel();
      })
      .then(resolve, reject);
  });
