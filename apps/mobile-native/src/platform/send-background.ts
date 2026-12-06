import type { DeferredQueue } from '@relay/client';
import {
  type BackgroundTime,
  type BackgroundToken,
  type ProblemLog,
  warnInConsole,
} from './background-time';

export type FlushResult = 'flushed' | 'expired';

interface Deadline {
  readonly reached: Promise<'expired'>;
  readonly passed: () => boolean;
  readonly cancel: () => void;
}

export class SendBackground {
  private held = 0;
  private flushing = false;
  private token: BackgroundToken | null = null;
  private readonly expiries = new Set<() => void>();

  constructor(
    private readonly queue: DeferredQueue,
    private readonly time: BackgroundTime | null,
    private readonly log: ProblemLog = warnInConsole,
  ) {}

  hold(): void {
    this.held += 1;
    this.ensureToken();
  }

  settled(): void {
    this.held = Math.max(0, this.held - 1);
    this.endWhenIdle();
  }

  async flushWithin(fallbackMs: number, first?: () => Promise<unknown>): Promise<FlushResult> {
    this.queue.pause();
    this.flushing = true;
    const deadline = this.deadline(this.ensureToken() ? null : fallbackMs);
    const work = this.flush(deadline, first).then(() => 'flushed' as const);
    const result = await Promise.race([work, deadline.reached]);
    deadline.cancel();
    return result;
  }

  release(): void {
    this.flushing = false;
    this.endWhenIdle();
  }

  resume(): void {
    this.queue.resume();
  }

  private async flush(deadline: Deadline, first?: () => Promise<unknown>): Promise<void> {
    try {
      await first?.();
    } catch (error) {
      this.log(`Pending draft edits could not be saved: ${String(error)}`);
    }
    if (deadline.passed()) {
      return;
    }
    await this.queue.flushAll();
  }

  private deadline(fallbackMs: number | null): Deadline {
    let passed = false;
    let expire = (): void => undefined;
    const reached = new Promise<'expired'>((resolve) => {
      expire = () => {
        passed = true;
        resolve('expired');
      };
    });
    this.expiries.add(expire);
    const timer = fallbackMs === null ? null : setTimeout(expire, fallbackMs);
    return {
      reached,
      passed: () => passed,
      cancel: () => {
        this.expiries.delete(expire);
        if (timer !== null) {
          clearTimeout(timer);
        }
      },
    };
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
    [...this.expiries].forEach((expire) => {
      expire();
    });
  }

  private endWhenIdle(): void {
    const { token } = this;
    if (token === null || this.held > 0 || this.flushing) {
      return;
    }
    this.token = null;
    token.end();
  }
}
