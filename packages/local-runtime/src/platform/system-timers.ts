import type { Timers } from './timers';

interface Unreffable {
  unref(): unknown;
}

const isUnreffable = (handle: unknown): handle is Unreffable =>
  typeof handle === 'object' &&
  handle !== null &&
  'unref' in handle &&
  typeof handle.unref === 'function';

const unrefWhenSupported = (handle: unknown): void => {
  if (!isUnreffable(handle)) {
    return;
  }
  handle.unref();
};

export const systemTimers: Timers = {
  after: (delayMs, callback) => {
    const timeout = setTimeout(callback, delayMs);
    unrefWhenSupported(timeout);
    return {
      cancel: () => {
        clearTimeout(timeout);
      },
    };
  },
};
