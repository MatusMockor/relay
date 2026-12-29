import { ChatRateLimitedError, type Clock, isChatAuthFailure, type Logger } from '@relay/engine';
import type { ChatConversationId } from '@relay/shared/domain';
import { type BackoffPolicy, backoffDelayMs } from '../background/backoff';
import type { ChatIntervals } from './chat-cadence';
import type { ChatCallBudget } from './chat-call-budget';
import type { RankedConversation } from './chat-temperature';

const RETRY: BackoffPolicy = { initialMs: 30_000, maxMs: 60 * 60_000, factor: 2 };
const MAX_FAILURES_PER_RUN = 3;

export type ChatPollWork = (ranked: RankedConversation, signal: AbortSignal) => Promise<number>;

export interface ChatPollLaneDeps {
  readonly name: string;
  readonly work: ChatPollWork;
  readonly budget: ChatCallBudget;
  readonly clock: Clock;
  readonly logger: Logger;
}

interface Visit {
  readonly at: number;
  readonly failures: number;
}

export class ChatPollLane {
  private readonly visits = new Map<ChatConversationId, Visit>();
  private pausedUntil = 0;

  constructor(private readonly deps: ChatPollLaneDeps) {}

  markAllDue(): void {
    this.visits.clear();
  }

  markDue(id: ChatConversationId): void {
    this.visits.delete(id);
  }

  track(ids: ReadonlySet<ChatConversationId>): void {
    [...this.visits.keys()].filter((id) => !ids.has(id)).forEach((id) => this.visits.delete(id));
  }

  visitedWithin(id: ChatConversationId, ms: number): boolean {
    const visit = this.visits.get(id);
    return visit !== undefined && visit.at > this.now() - ms;
  }

  async run(
    ranked: readonly RankedConversation[],
    intervals: ChatIntervals,
    signal: AbortSignal,
  ): Promise<void> {
    const due = this.dueOf(ranked, intervals);
    let failures = 0;
    for (const entry of due) {
      if (signal.aborted || this.now() < this.pausedUntil || !this.deps.budget.hasCall()) {
        return;
      }
      const succeeded = await this.visit(entry, signal);
      failures = succeeded ? 0 : failures + 1;
      if (failures >= MAX_FAILURES_PER_RUN) {
        return;
      }
    }
  }

  private dueOf(
    ranked: readonly RankedConversation[],
    intervals: ChatIntervals,
  ): RankedConversation[] {
    const order: Readonly<Record<RankedConversation['temperature'], number>> = {
      hot: 0,
      warm: 1,
      cold: 2,
    };
    return ranked
      .filter(({ conversation, temperature }) => {
        const visit = this.visits.get(conversation.id);
        return visit === undefined || this.dueAt(visit, intervals[temperature]) <= this.now();
      })
      .sort(
        (left, right) =>
          order[left.temperature] - order[right.temperature] ||
          this.visitedAt(left) - this.visitedAt(right),
      );
  }

  private async visit(entry: RankedConversation, signal: AbortSignal): Promise<boolean> {
    const { id } = entry.conversation;
    const startedAt = this.now();
    const failures = this.visits.get(id)?.failures ?? 0;
    this.visits.set(id, { at: startedAt, failures: 0 });
    try {
      this.deps.budget.spend(await this.deps.work(entry, signal));
      return true;
    } catch (error) {
      if (signal.aborted) {
        return false;
      }
      this.deps.budget.spend(1);
      this.noteFailure(id, failures + 1, error);
      return false;
    }
  }

  private noteFailure(id: ChatConversationId, failures: number, error: unknown): void {
    this.deps.logger.warn('Failed to poll a chat conversation', {
      lane: this.deps.name,
      conversationId: id,
      failures,
      error,
    });
    if (error instanceof ChatRateLimitedError) {
      this.visits.delete(id);
      this.pausedUntil = this.now() + error.retryAfterMs;
      return;
    }
    if (isChatAuthFailure(error)) {
      this.pausedUntil = Number.POSITIVE_INFINITY;
      return;
    }
    this.visits.set(id, { at: this.now(), failures });
  }

  private dueAt({ at, failures }: Visit, intervalMs: number): number {
    return at + (failures === 0 ? intervalMs : backoffDelayMs(RETRY, failures));
  }

  private visitedAt({ conversation }: RankedConversation): number {
    return this.visits.get(conversation.id)?.at ?? 0;
  }

  private now(): number {
    return this.deps.clock.now().getTime();
  }
}
