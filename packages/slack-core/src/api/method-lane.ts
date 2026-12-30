import { ChatRateLimitedError } from '@relay/engine';
import { LanePace, type PaceLimit } from './lane-pace';
import { rateLimited } from './slack-api-errors';

export type SlackPriority = 'user' | 'background';

export interface LaneTask<Result> {
  readonly priority: SlackPriority;
  readonly rateLimitRetries: number;
  readonly backgroundIntervalMs: number;
  readonly limits?: readonly PaceLimit[];
  readonly signal?: AbortSignal | undefined;
  run(): Promise<Result>;
}

interface Job {
  readonly priority: SlackPriority;
  readonly backgroundIntervalMs: number;
  readonly limits: readonly PaceLimit[];
  readonly failsWhenPaused: boolean;
  retriesLeft: number;
  execute(): Promise<void>;
  reject(error: Error): void;
}

const PRIORITIES: readonly SlackPriority[] = ['user', 'background'];

const asError = (error: unknown): Error =>
  error instanceof Error ? error : new Error('Neznáma chyba.');

export class MethodLane {
  private readonly waiting: Record<SlackPriority, Job[]> = { user: [], background: [] };
  private readonly running = new Set<SlackPriority>();
  private readonly pace = new LanePace();
  private pausedUntil = 0;
  private nextBackgroundAt = 0;
  private timer: NodeJS.Timeout | null = null;

  get idle(): boolean {
    return (
      this.running.size === 0 &&
      this.waiting.user.length === 0 &&
      this.waiting.background.length === 0 &&
      this.pace.settled &&
      Math.max(this.pausedUntil, this.nextBackgroundAt) <= Date.now()
    );
  }

  submit<Result>(task: LaneTask<Result>): Promise<Result> {
    return new Promise<Result>((resolve, reject) => {
      const { signal } = task;
      const job: Job = {
        priority: task.priority,
        backgroundIntervalMs: task.backgroundIntervalMs,
        limits: task.limits ?? [],
        failsWhenPaused: task.rateLimitRetries === 0,
        retriesLeft: task.rateLimitRetries,
        execute: async () => {
          signal?.throwIfAborted();
          resolve(await task.run());
          signal?.removeEventListener('abort', abandon);
        },
        reject: (error) => {
          signal?.removeEventListener('abort', abandon);
          reject(error);
        },
      };
      const abandon = () => {
        const queue = this.waiting[job.priority];
        const index = queue.indexOf(job);
        if (index === -1) {
          return;
        }
        queue.splice(index, 1);
        this.schedule();
        job.reject(asError(signal?.reason));
      };
      signal?.addEventListener('abort', abandon, { once: true });
      this.waiting[job.priority].push(job);
      this.pump();
    });
  }

  private pump(): void {
    this.rejectPaused();
    for (const priority of PRIORITIES) {
      this.startNext(priority);
    }
    this.schedule();
  }

  private rejectPaused(): void {
    const remaining = this.pausedUntil - Date.now();
    if (remaining <= 0) {
      return;
    }
    const refused = this.waiting.user.filter((job) => job.failsWhenPaused);
    this.waiting.user = this.waiting.user.filter((job) => !job.failsWhenPaused);
    for (const job of refused) {
      job.reject(rateLimited(remaining));
    }
  }

  private openAt(priority: SlackPriority): number {
    return priority === 'user'
      ? this.pausedUntil
      : Math.max(this.pausedUntil, this.nextBackgroundAt);
  }

  private readyAt(priority: SlackPriority): number {
    const paced = this.waiting[priority].map(({ limits }) => this.pace.readyAt(limits));
    return Math.max(this.openAt(priority), Math.min(...paced));
  }

  private takeReady(priority: SlackPriority): Job | undefined {
    const now = Date.now();
    const queue = this.waiting[priority];
    const index = queue.findIndex(({ limits }) => this.pace.readyAt(limits) <= now);
    return index === -1 ? undefined : queue.splice(index, 1)[0];
  }

  private startNext(priority: SlackPriority): void {
    if (this.running.has(priority) || this.openAt(priority) > Date.now()) {
      return;
    }
    const job = this.takeReady(priority);
    if (job === undefined) {
      return;
    }
    this.running.add(priority);
    if (priority === 'background') {
      this.nextBackgroundAt = Date.now() + job.backgroundIntervalMs;
    }
    void job
      .execute()
      .catch((error: unknown) => {
        this.recover(job, asError(error));
      })
      .finally(() => {
        this.running.delete(priority);
        this.pace.note(job.limits);
        this.pump();
      });
  }

  private recover(job: Job, error: Error): void {
    if (!(error instanceof ChatRateLimitedError)) {
      job.reject(error);
      return;
    }
    this.pausedUntil = Math.max(this.pausedUntil, Date.now() + error.retryAfterMs);
    if (job.retriesLeft === 0) {
      job.reject(error);
      return;
    }
    job.retriesLeft -= 1;
    this.waiting[job.priority].unshift(job);
  }

  private schedule(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const pending = PRIORITIES.filter(
      (priority) => this.waiting[priority].length > 0 && !this.running.has(priority),
    );
    if (pending.length === 0) {
      return;
    }
    const wakeAt = Math.min(...pending.map((priority) => this.readyAt(priority)));
    this.timer = setTimeout(
      () => {
        this.timer = null;
        this.pump();
      },
      Math.max(1, wakeAt - Date.now()),
    );
  }
}
