import type { Clock, Logger } from '@relay/engine';
import type { EventHub, TimerHandle, Timers } from '@relay/local-runtime';
import {
  type AgentRunOpenRequest,
  type AgentSourceKind,
  mostRestrictiveDelivery,
  type NotificationPolicy,
  type NotificationPreferences,
  type ThreadId,
  type ThreadSummary,
} from '@relay/shared/domain';
import type { ConversationOpenTarget } from '@relay/shared/ipc';
import type { RealtimeEvent } from '@relay/shared/realtime';
import { LatestSummaries } from './latest-summaries';
import { digestBody, senderOf } from './new-mail-copy';

export interface MailNotification {
  readonly title: string;
  readonly body: string;
  readonly threadId: ThreadId | null;
  readonly conversation?: ConversationOpenTarget;
  readonly agentRun?: AgentRunOpenRequest;
  readonly agentSources?: readonly AgentSourceKind[];
}

export interface NotificationPresenter {
  show(notification: MailNotification): void;
}

export interface NewMailNotifierDeps {
  readonly hub: EventHub<RealtimeEvent>;
  readonly presenter: NotificationPresenter;
  readonly preferences: () => Promise<NotificationPreferences>;
  readonly policy: NotificationPolicy;
  readonly clock: Clock;
  readonly timers: Timers;
  readonly logger: Logger;
  readonly digestIntervalMs?: number;
}

const DEFAULT_DIGEST_INTERVAL_MS = 15 * 60_000;

export class NewMailNotifier {
  private readonly seen = new Map<ThreadId, number>();
  private readonly digest = new Set<ThreadId>();
  private readonly summaries = new LatestSummaries();
  private startedAt = 0;
  private unsubscribe: (() => void) | null = null;
  private digestTimer: TimerHandle | null = null;
  private generation = 0;

  constructor(private readonly deps: NewMailNotifierDeps) {}

  start(): void {
    this.startedAt = this.deps.clock.now().getTime();
    this.unsubscribe ??= this.deps.hub.subscribe((event) => {
      if (event.type !== 'thread.upserted') {
        return;
      }
      this.guard(this.consider(event.data.thread, this.generation));
    });
  }

  stop(): void {
    this.generation += 1;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.digestTimer?.cancel();
    this.digestTimer = null;
    this.digest.clear();
    this.summaries.clear();
  }

  private guard(work: Promise<void>): void {
    work.catch((error: unknown) => {
      this.deps.logger.warn('Failed to show a new mail notification', { error });
    });
  }

  private async consider(thread: ThreadSummary, generation: number): Promise<void> {
    const fresh = this.isFresh(thread);
    this.summaries.remember(thread);
    if (!fresh) {
      return;
    }
    this.summaries.hold(thread);
    try {
      await this.decide(thread, generation);
    } finally {
      this.summaries.release(thread.id);
    }
  }

  private async decide(thread: ThreadSummary, generation: number): Promise<void> {
    const preferences = await this.deps.preferences();
    if (generation !== this.generation) {
      return;
    }
    const current = this.summaries.latest(thread.id) ?? thread;
    const delivery = mostRestrictiveDelivery([
      this.deps.policy(thread, preferences),
      this.deps.policy(current, preferences),
    ]);
    if (delivery === 'immediate') {
      this.leaveDigest(thread.id);
      this.deps.presenter.show({
        title: senderOf(thread),
        body: thread.subject,
        threadId: thread.id,
      });
      return;
    }
    if (delivery === 'digest' && !this.digest.has(thread.id)) {
      this.digest.add(thread.id);
      this.summaries.hold(current);
      this.scheduleDigest();
    }
  }

  private leaveDigest(id: ThreadId): void {
    if (this.digest.delete(id)) {
      this.summaries.release(id);
    }
  }

  private isFresh(thread: ThreadSummary): boolean {
    const arrivedAt = Date.parse(thread.lastMessageAt);
    const previous = this.seen.get(thread.id) ?? this.startedAt;
    this.seen.set(thread.id, Math.max(previous, arrivedAt));
    return thread.unread && arrivedAt > previous;
  }

  private scheduleDigest(): void {
    if (this.digestTimer !== null) {
      return;
    }
    const interval = this.deps.digestIntervalMs ?? DEFAULT_DIGEST_INTERVAL_MS;
    this.digestTimer = this.deps.timers.after(interval, () => {
      this.digestTimer = null;
      this.guard(this.flushDigest(this.generation));
    });
  }

  private async flushDigest(generation: number): Promise<void> {
    const ids = [...this.digest];
    this.digest.clear();
    if (ids.length === 0) {
      return;
    }
    try {
      const preferences = await this.deps.preferences();
      if (generation !== this.generation) {
        return;
      }
      const count = ids
        .map((id) => this.summaries.latest(id))
        .filter((thread) => thread !== undefined)
        .filter((thread) => this.deps.policy(thread, preferences) === 'digest').length;
      if (count > 0) {
        this.deps.presenter.show({ title: 'Relay', body: digestBody(count), threadId: null });
      }
    } finally {
      ids.forEach((id) => {
        this.summaries.release(id);
      });
    }
  }
}
