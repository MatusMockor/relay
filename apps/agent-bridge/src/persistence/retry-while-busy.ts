import { setTimeout as delay } from 'node:timers/promises';

const WAITS_MS: readonly number[] = [50, 100, 200, 400, 800, 1_600];
const BUSY = /^SQLITE_(BUSY|LOCKED)/;

export const isBusy = (error: unknown): boolean => {
  if (!(error instanceof Error)) {
    return false;
  }
  if ('code' in error && typeof error.code === 'string' && BUSY.test(error.code)) {
    return true;
  }
  return isBusy(error.cause);
};

export const retryWhileBusy = async <Result>(
  work: () => Result,
  signal?: AbortSignal,
): Promise<Result> => {
  const attempt = (): Result => {
    signal?.throwIfAborted();
    return work();
  };
  for (const wait of WAITS_MS) {
    try {
      return attempt();
    } catch (error) {
      if (!isBusy(error)) {
        throw error;
      }
    }
    await delay(wait, undefined, { signal });
  }
  return attempt();
};
