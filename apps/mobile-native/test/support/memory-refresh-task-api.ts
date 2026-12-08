import type {
  RefreshListener,
  RefreshScheduleResult,
  RefreshTaskApi,
} from '../../src/background/refresh-task-api';

export interface RecordedFinish {
  readonly id: string;
  readonly success: boolean;
  readonly accepted: boolean;
}

export class MemoryRefreshTaskApi implements RefreshTaskApi {
  readonly finishes: RecordedFinish[] = [];
  readonly schedules: number[] = [];
  scheduleAnswer: RefreshScheduleResult = 'scheduled';
  private pending: string | null = null;
  private readonly started = new Set<RefreshListener>();
  private readonly expired = new Set<RefreshListener>();
  private readonly completed = new Set<string>();

  onStarted(listener: RefreshListener): () => void {
    this.started.add(listener);
    return () => {
      this.started.delete(listener);
    };
  }

  onExpired(listener: RefreshListener): () => void {
    this.expired.add(listener);
    return () => {
      this.expired.delete(listener);
    };
  }

  takePending(): string | null {
    const { pending } = this;
    this.pending = null;
    return pending;
  }

  finish(id: string, success: boolean): Promise<boolean> {
    const accepted = !this.completed.has(id);
    this.completed.add(id);
    this.finishes.push({ id, success, accepted });
    return Promise.resolve(accepted);
  }

  schedule(minutes: number): Promise<RefreshScheduleResult> {
    this.schedules.push(minutes);
    return Promise.resolve(this.scheduleAnswer);
  }

  listeners(): number {
    return this.started.size + this.expired.size;
  }

  launchBeforeSubscribe(id: string): void {
    this.pending = id;
  }

  launch(id: string): void {
    this.started.forEach((listener) => {
      listener(id);
    });
  }

  expire(id: string): void {
    this.completed.add(id);
    this.expired.forEach((listener) => {
      listener(id);
    });
  }
}
