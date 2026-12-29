import { setTimeout as delay } from 'node:timers/promises';

export const pause = async (delayMs: number, signal: AbortSignal): Promise<void> => {
  if (delayMs > 0) {
    await delay(delayMs, undefined, { signal }).catch(() => undefined);
  }
};
