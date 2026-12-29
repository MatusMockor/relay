import type { ChatSync, Clock, Logger } from '@relay/engine';
import type { ChatConnectionId, ChatConversationId } from '@relay/shared/domain';
import { PeriodicRunner } from '../background/periodic-runner';
import type { Timers } from '../platform/timers';
import type { ChatCadence } from './chat-cadence';
import { ChatCallBudget } from './chat-call-budget';
import { ChatPollLane } from './chat-poll-lane';
import { rankConversations } from './chat-temperature';

export interface ChatPollerDeps {
  readonly connectionId: ChatConnectionId;
  readonly sync: ChatSync;
  readonly isLive: () => boolean;
  readonly cadence: ChatCadence;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
}

export class ChatPoller {
  private readonly history: ChatPollLane;
  private readonly readState: ChatPollLane;
  private readonly runner: PeriodicRunner;
  private readonly openedAt = new Map<ChatConversationId, number>();
  private readonly lifetime = new AbortController();

  constructor(private readonly deps: ChatPollerDeps) {
    const { sync, clock, logger, cadence } = deps;
    this.history = new ChatPollLane({
      name: 'history',
      budget: new ChatCallBudget(clock, cadence.historyCallsPerMinute, cadence.maxBurst),
      work: ({ conversation, temperature }, signal) =>
        sync.syncConversation(
          conversation.id,
          temperature === 'hot' ? 'refresh' : 'catchUp',
          signal,
        ),
      clock,
      logger,
    });
    this.readState = new ChatPollLane({
      name: 'read-state',
      budget: new ChatCallBudget(clock, cadence.readStateCallsPerMinute, cadence.maxBurst),
      work: async ({ conversation }) => {
        await sync.syncReadState(conversation.id);
        return 1;
      },
      clock,
      logger,
    });
    this.runner = new PeriodicRunner(
      () => this.tick(),
      cadence.tickMs,
      deps.timers,
      (error) => {
        logger.warn('Failed to plan chat polling', { error });
      },
    );
  }

  start(): void {
    this.runner.start();
  }

  async stop(): Promise<void> {
    this.lifetime.abort();
    this.runner.stop();
    await this.runner.idle();
  }

  catchUp(): void {
    this.history.markAllDue();
    this.kick();
  }

  recheck(conversationId: ChatConversationId): void {
    this.history.markDue(conversationId);
    this.kick();
  }

  opened(conversationId: ChatConversationId): void {
    this.openedAt.set(conversationId, this.deps.clock.now().getTime());
    if (this.history.visitedWithin(conversationId, this.deps.cadence.reopenAfterMs)) {
      return;
    }
    this.recheck(conversationId);
  }

  kick(): void {
    if (!this.runner.isActive) {
      return;
    }
    void this.runner.trigger();
  }

  private async tick(): Promise<void> {
    const { signal } = this.lifetime;
    const { cadence, clock, connectionId, sync } = this.deps;
    const conversations = await sync.trackedConversations(connectionId);
    const tracked = new Set(conversations.map(({ id }) => id));
    this.history.track(tracked);
    this.readState.track(tracked);
    const now = clock.now().getTime();
    const ranked = rankConversations(conversations, this.openedAt, now, cadence);
    const intervals = this.deps.isLive() ? cadence.live : cadence.polling;
    await this.history.run(ranked, intervals, signal);
    const unread = ranked.filter(({ conversation }) => conversation.unreadCount > 0);
    await this.readState.run(unread, cadence.readState, signal);
  }
}
