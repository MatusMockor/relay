import type { IntervalTask, IntervalTimer } from '@relay/engine';

export class RecordingIntervalTimer implements IntervalTimer {
  readonly intervals: number[] = [];

  repeat(intervalMs: number, task: IntervalTask): () => void {
    this.intervals.push(intervalMs);
    const handle = setInterval(() => {
      void task();
    }, intervalMs);
    return () => {
      clearInterval(handle);
    };
  }
}
