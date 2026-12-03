import type { Scheduler } from '@relay/engine';

export class CountingScheduler implements Scheduler {
  yields = 0;

  yield(): Promise<void> {
    this.yields += 1;
    return Promise.resolve();
  }
}
