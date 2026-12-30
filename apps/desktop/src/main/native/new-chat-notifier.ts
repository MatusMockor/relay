import type { ChatMessageRecord, Clock, Logger } from '@relay/engine';
import type { EventHub, TimerHandle, Timers } from '@relay/local-runtime';
import {
  type ChatConversationId,
  type ChatEvent,
  type ChatMessageId,
  type ChatTs,
  compareChatTs,
} from '@relay/shared/domain';
import {
  type ChatNotificationPreferences,
  concernsOwner,
  isUnreadChatMessage,
  resolveChatNotificationDelivery,
} from './chat-notification-policy';
import type { ChatNotificationSource, ChatNotificationTarget } from './chat-notification-source';
import { chatNotificationBody, chatNotificationTitle } from './new-chat-copy';
import { digestBody } from './new-mail-copy';
import type { NotificationPresenter } from './new-mail-notifier';

export interface NewChatNotifierDeps {
  readonly hub: EventHub<ChatEvent>;
  readonly source: ChatNotificationSource;
  readonly presenter: NotificationPresenter;
  readonly enabled: () => Promise<boolean>;
  readonly preferences: () => Promise<ChatNotificationPreferences>;
  readonly clock: Clock;
  readonly timers: Timers;
  readonly logger: Logger;
  readonly digestIntervalMs?: number;
}

type MessagesChanged = Extract<ChatEvent, { type: 'messages.changed' }>;

interface PendingMessage {
  readonly conversationId: ChatConversationId;
  readonly ts: ChatTs;
}

const DEFAULT_DIGEST_INTERVAL_MS = 15 * 60_000;

const chatTsAt = (date: Date): ChatTs => (date.getTime() / 1_000).toFixed(6);

const replyThreadOf = ({ threadTs, ts }: ChatMessageRecord): ChatTs | null =>
  threadTs === ts ? null : threadTs;

const streamOf = (message: ChatMessageRecord): string => {
  const threadTs = replyThreadOf(message);
  return threadTs === null ? message.conversationId : `${message.conversationId}:${threadTs}`;
};

export class NewChatNotifier {
  private readonly seen = new Map<string, ChatTs>();
  private readonly digest = new Map<ChatMessageId, PendingMessage>();
  private startedAt: ChatTs = chatTsAt(new Date(0));
  private unsubscribe: (() => void) | null = null;
  private digestTimer: TimerHandle | null = null;
  private generation = 0;

  constructor(private readonly deps: NewChatNotifierDeps) {}

  start(): void {
    this.startedAt = chatTsAt(this.deps.clock.now());
    this.unsubscribe ??= this.deps.hub.subscribe((event) => {
      if (event.type !== 'messages.changed') {
        return;
      }
      this.guard(this.consider(event, this.generation));
    });
  }

  stop(): void {
    this.generation += 1;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.digestTimer?.cancel();
    this.digestTimer = null;
    this.digest.clear();
    this.seen.clear();
  }

  private guard(work: Promise<void>): void {
    work.catch((error: unknown) => {
      this.deps.logger.warn('Failed to show a new chat notification', { error });
    });
  }

  private async consider(event: MessagesChanged, generation: number): Promise<void> {
    const recent = await this.deps.source.recent(event.conversationId, event.threadTs);
    if (generation !== this.generation) {
      return;
    }
    const fresh = this.takeFresh(recent);
    if (fresh.length === 0) {
      return;
    }
    const target = await this.deps.source.target(event.conversationId);
    if (target === null) {
      return;
    }
    const relevant = fresh.filter((message) => concernsOwner(target, message));
    if (relevant.length === 0) {
      return;
    }
    await this.deliver(target, relevant, generation);
  }

  private async deliver(
    target: ChatNotificationTarget,
    messages: readonly ChatMessageRecord[],
    generation: number,
  ): Promise<void> {
    const delivery = await this.deliveryOf(target);
    if (generation !== this.generation || delivery === 'silent') {
      return;
    }
    if (delivery === 'digest') {
      messages.forEach(({ id, conversationId, ts }) => {
        this.digest.set(id, { conversationId, ts });
      });
      this.scheduleDigest();
      return;
    }
    messages.slice(-1).forEach((message) => {
      this.deps.presenter.show({
        title: chatNotificationTitle(target.conversation, message),
        body: chatNotificationBody(message),
        threadId: null,
        conversation: {
          conversationId: message.conversationId,
          threadTs: replyThreadOf(message),
        },
      });
    });
  }

  private async deliveryOf(target: ChatNotificationTarget) {
    if (!(await this.deps.enabled())) {
      return 'silent';
    }
    return resolveChatNotificationDelivery(target, await this.deps.preferences());
  }

  private takeFresh(messages: readonly ChatMessageRecord[]): ChatMessageRecord[] {
    const ordered = [...messages].sort((left, right) => compareChatTs(left.ts, right.ts));
    return ordered.filter((message) => {
      const stream = streamOf(message);
      if (compareChatTs(message.ts, this.seen.get(stream) ?? this.startedAt) <= 0) {
        return false;
      }
      this.seen.set(stream, message.ts);
      return true;
    });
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
    const pending = [...this.digest.values()];
    this.digest.clear();
    const waiting = await Promise.all(pending.map((message) => this.isStillWaiting(message)));
    const count = waiting.filter(Boolean).length;
    if (generation !== this.generation || count === 0) {
      return;
    }
    this.deps.presenter.show({ title: 'Slack', body: digestBody(count), threadId: null });
  }

  private async isStillWaiting(message: PendingMessage): Promise<boolean> {
    const target = await this.deps.source.target(message.conversationId);
    if (target === null || !isUnreadChatMessage(target, message)) {
      return false;
    }
    return (await this.deliveryOf(target)) === 'digest';
  }
}
