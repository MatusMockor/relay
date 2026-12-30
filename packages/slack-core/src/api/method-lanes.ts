import type { LaneOwner } from './lane-owner';
import { type LaneTask, MethodLane } from './method-lane';
import type { SlackMethod } from './slack-methods';

export class MethodLanes {
  private readonly lanes = new Map<string, MethodLane>();

  submit<Result>(owner: LaneOwner, method: SlackMethod, task: LaneTask<Result>): Promise<Result> {
    this.dropIdle();
    const key = `${owner} ${method}`;
    const lane = this.lanes.get(key) ?? new MethodLane();
    this.lanes.set(key, lane);
    return lane.submit(task);
  }

  private dropIdle(): void {
    for (const [key, lane] of this.lanes) {
      if (lane.idle) {
        this.lanes.delete(key);
      }
    }
  }
}
