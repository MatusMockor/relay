import type { DeferredQueue } from '@relay/client';
import {
  type BackgroundTime,
  type BackgroundToken,
  type ProblemLog,
  warnInConsole,
} from './background-time';
import { type FlushDeadline, startDeadline } from './flush-deadline';

export type FlushResult = 'flushed' | 'expired';

export class SendBackground {
  private held = 0;
  private flushing = false;
  private cutOff = false;
  private token: BackgroundToken | null = null;
  private readonly deadlines = new Set<FlushDeadline>();
  private readonly preparing = new Set<Promise<unknown>>();

  constructor(
    private readonly queue: DeferredQueue,
    private readonly time: BackgroundTime | null,
    private readonly log: ProblemLog = warnInConsole,
  ) {}

  hold(): void {
    this.held += 1;
    if (this.cutOff) {
      return;
    }
    this.ensureToken();
  }

  settled(): void {
    this.held = Math.max(0, this.held - 1);
    this.endWhenIdle();
  }

  async flushWithin(fallbackMs: number, first?: () => Promise<unknown>): Promise<FlushResult> {
    this.queue.pause();
    this.flushing = true;
    const deadline = startDeadline(this.ensureToken() ? null : fallbackMs, () => {
      this.cutOff = true;
    });
    this.deadlines.add(deadline);
    const work = this.flush(deadline, first).then(() => 'flushed' as const);
    const result = await Promise.race([work, deadline.reached]);
    deadline.cancel();
    this.deadlines.delete(deadline);
    return result;
  }

  prepare<T>(work: Promise<T>): Promise<T> {
    this.preparing.add(work);
    const done = (): void => {
      this.preparing.delete(work);
    };
    work.then(done, done);
    return work;
  }

  mayHandOff(): boolean {
    return !this.cutOff;
  }

  release(): void {
    this.flushing = false;
    this.cutOff = true;
    this.endToken();
  }

  resume(): void {
    this.cutOff = false;
    this.queue.resume();
    if (this.held === 0) {
      return;
    }
    this.ensureToken();
  }

  private async flush(deadline: FlushDeadline, first?: () => Promise<unknown>): Promise<void> {
    try {
      await first?.();
    } catch (error) {
      this.log(`Pending draft edits could not be saved: ${String(error)}`);
    }
    await this.preparations(deadline);
    if (deadline.passed()) {
      return;
    }
    await this.queue.flushAll();
  }

  private async preparations(deadline: FlushDeadline): Promise<void> {
    while (this.preparing.size > 0 && !deadline.passed()) {
      await Promise.allSettled([...this.preparing]);
    }
  }

  private ensureToken(): boolean {
    if (this.token !== null) {
      return true;
    }
    const token: BackgroundToken | null =
      this.time?.begin(() => {
        this.expire(token);
      }) ?? null;
    this.token = token;
    return token !== null;
  }

  private expire(token: BackgroundToken | null): void {
    if (token === null || this.token !== token) {
      return;
    }
    this.token = null;
    token.end();
    [...this.deadlines].forEach((deadline) => {
      deadline.expire();
    });
  }

  private endWhenIdle(): void {
    if (this.held > 0 || this.flushing) {
      return;
    }
    this.endToken();
  }

  private endToken(): void {
    const { token } = this;
    if (token === null) {
      return;
    }
    this.token = null;
    token.end();
  }
}
