import type { Scheduler } from '../../ports/scheduler';

export const immediateScheduler: Scheduler = {
  yield: () => Promise.resolve(),
};
