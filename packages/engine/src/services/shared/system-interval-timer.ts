import type { IntervalTask, IntervalTimer } from '../../ports/interval-timer';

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

export const systemIntervalTimer: IntervalTimer = {
  repeat(intervalMs: number, task: IntervalTask): () => void {
    const handle = setInterval(() => {
      void task();
    }, intervalMs);
    unrefWhenSupported(handle);
    return () => {
      clearInterval(handle);
    };
  },
};
