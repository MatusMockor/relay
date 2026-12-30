import { type ChatLiveSession, type Clock, isChatAuthFailure, type Logger } from '@relay/engine';
import type { ChatLiveListener } from '@relay/engine';
import { backoffDelayMs, DEFAULT_IDLE_BACKOFF } from '../background/backoff';
import type { TimerHandle, Timers } from '../platform/timers';

export interface ChatLiveLinkDeps {
  readonly open: (listener: ChatLiveListener) => Promise<ChatLiveSession>;
  readonly onEvent: ChatLiveListener['onEvent'];
  readonly onUp: () => void;
  readonly stableAfterMs: number;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
}

interface Attempt {
  session: ChatLiveSession | null;
  openedAt: number;
  interrupted: boolean;
  ended: boolean;
}

export class ChatLiveLink {
  private current: Attempt | null = null;
  private retry: TimerHandle | null = null;
  private failures = 0;
  private stopped = false;

  constructor(private readonly deps: ChatLiveLinkDeps) {}

  get isUp(): boolean {
    return this.current?.session != null;
  }

  get isDelivering(): boolean {
    return this.isUp && this.current?.interrupted === false;
  }

  async connect(): Promise<void> {
    if (this.stopped) {
      return;
    }
    const attempt: Attempt = { session: null, openedAt: 0, interrupted: false, ended: false };
    this.current = attempt;
    try {
      const session = await this.deps.open({
        onEvent: (event) => {
          if (attempt.ended || this.stopped) {
            return;
          }
          this.deps.onEvent(event);
        },
        onClosed: (error) => {
          this.lost(attempt, error);
        },
        onInterrupted: () => {
          attempt.interrupted = true;
        },
        onRestored: () => {
          attempt.interrupted = false;
        },
      });
      await this.adopt(attempt, session);
    } catch (error) {
      this.lost(attempt, error);
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.retry?.cancel();
    this.retry = null;
    const session = this.current?.session ?? null;
    this.current = null;
    if (session === null) {
      return;
    }
    await this.close(session);
  }

  private async adopt(attempt: Attempt, session: ChatLiveSession): Promise<void> {
    if (this.stopped || attempt.ended) {
      await this.close(session);
      return;
    }
    attempt.session = session;
    attempt.openedAt = this.deps.clock.now().getTime();
    this.deps.onUp();
  }

  private lost(attempt: Attempt, error: unknown): void {
    if (attempt.ended || this.stopped) {
      return;
    }
    attempt.ended = true;
    const wasStable =
      attempt.session !== null &&
      this.deps.clock.now().getTime() - attempt.openedAt >= this.deps.stableAfterMs;
    attempt.session = null;
    if (isChatAuthFailure(error)) {
      this.deps.logger.warn('The chat live session was refused', { error });
      return;
    }
    this.failures = wasStable ? 1 : this.failures + 1;
    const delayMs = backoffDelayMs(DEFAULT_IDLE_BACKOFF, this.failures);
    this.deps.logger.warn('The chat live session is down, retrying', { delayMs, error });
    this.retry = this.deps.timers.after(delayMs, () => {
      this.retry = null;
      void this.connect();
    });
  }

  private async close(session: ChatLiveSession): Promise<void> {
    await session.close().catch((error: unknown) => {
      this.deps.logger.warn('Failed to close a chat live session', { error });
    });
  }
}
