import { type CallbackErrorReporter, runGuarded } from '../shims/callback-errors';

type Callback = (...args: unknown[]) => void;
type ScheduleTimeout = (callback: () => void, delay: number) => unknown;
type CancelTimeout = (handle: unknown) => void;

export interface TimerGlobals {
  setInterval: (callback: Callback, delay?: number, ...args: unknown[]) => number;
  clearInterval: (id: unknown) => void;
  setImmediate: (callback: Callback, ...args: unknown[]) => unknown;
  clearImmediate: CancelTimeout;
}

export const createTimerGlobals = (
  scheduleTimeout: ScheduleTimeout,
  cancelTimeout: CancelTimeout,
  report: CallbackErrorReporter,
): TimerGlobals => {
  const intervals = new Map<number, unknown>();
  let nextId = 1;

  const setInterval = (callback: Callback, delay = 0, ...args: unknown[]): number => {
    const id = nextId;
    nextId += 1;
    const tick = (): void => {
      if (!intervals.has(id)) {
        return;
      }
      intervals.set(id, scheduleTimeout(tick, delay));
      runGuarded(callback, args, report);
    };
    intervals.set(id, scheduleTimeout(tick, delay));
    return id;
  };

  const clearInterval = (id: unknown): void => {
    if (typeof id !== 'number' || !intervals.has(id)) {
      return;
    }
    cancelTimeout(intervals.get(id));
    intervals.delete(id);
  };

  const setImmediate = (callback: Callback, ...args: unknown[]): unknown =>
    scheduleTimeout(() => {
      runGuarded(callback, args, report);
    }, 0);

  return { setInterval, clearInterval, setImmediate, clearImmediate: cancelTimeout };
};
