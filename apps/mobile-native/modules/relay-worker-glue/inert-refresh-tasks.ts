import type { RefreshScheduleResult, RefreshTaskApi } from '../../src/background/refresh-task-api';

const NOT_LINKED = 'The RelayRefreshTasks native module is not linked, background refresh is off';

export const inertRefreshTasks = (warn: (message: string) => void): RefreshTaskApi => {
  const state = { warned: false };
  const warnOnce = (): void => {
    if (state.warned) {
      return;
    }
    state.warned = true;
    warn(NOT_LINKED);
  };
  return {
    onStarted: () => {
      warnOnce();
      return () => undefined;
    },
    onExpired: () => () => undefined,
    takePending: () => null,
    finish: () => Promise.resolve(false),
    schedule: (): Promise<RefreshScheduleResult> => {
      warnOnce();
      return Promise.resolve('unavailable');
    },
  };
};
