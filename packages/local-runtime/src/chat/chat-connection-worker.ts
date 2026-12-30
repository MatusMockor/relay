import type { ChatContentEvent, ChatLiveEvent, ChatSync, Clock, Logger } from '@relay/engine';
import {
  type ChatConnectionId,
  chatConversationId,
  type ChatConversationId,
} from '@relay/shared/domain';
import type { TimerHandle, Timers } from '../platform/timers';
import type { ChatCadence } from './chat-cadence';
import { ChatDirectoryRefresher } from './chat-directory-refresher';
import { ChatEventQueue } from './chat-event-queue';
import { ChatLiveLink } from './chat-live-link';
import { ChatPoller } from './chat-poller';
import { settleWithin } from './settle-within';

export interface ChatConnectionWorkerDeps {
  readonly sync: ChatSync;
  readonly cadence: ChatCadence;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
}

export class ChatConnectionWorker {
  private readonly link: ChatLiveLink;
  private readonly poller: ChatPoller;
  private readonly directory: ChatDirectoryRefresher;
  private readonly queue: ChatEventQueue;
  private waiting: TimerHandle | null = null;
  private stopped = false;

  constructor(
    private readonly connectionId: ChatConnectionId,
    private readonly deps: ChatConnectionWorkerDeps,
  ) {
    const shared = { ...deps, connectionId };
    this.poller = new ChatPoller({ ...shared, isLive: () => this.link.isDelivering });
    this.directory = new ChatDirectoryRefresher({
      ...shared,
      onRefreshed: () => {
        this.poller.kick();
      },
    });
    this.queue = new ChatEventQueue(
      (event) => deps.sync.applyLive(connectionId, event),
      (event, error) => {
        this.recover(event, error);
      },
    );
    this.link = new ChatLiveLink({
      ...deps,
      stableAfterMs: deps.cadence.stableAfterMs,
      open: (listener) => deps.sync.openLive(connectionId, listener),
      onEvent: (event) => {
        this.receive(event);
      },
      onUp: () => {
        this.poller.catchUp();
      },
    });
  }

  get isLive(): boolean {
    return this.link.isUp;
  }

  start(): void {
    this.begin().catch((error: unknown) => {
      this.deps.logger.error('Failed to start a chat connection', { error });
    });
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.waiting?.cancel();
    this.waiting = null;
    const stopping = Promise.all([
      this.link.stop(),
      this.queue.stop(),
      this.poller.stop(),
      this.directory.stop(),
    ]);
    await settleWithin(stopping, this.deps.cadence.stopWaitMs, this.deps.timers);
  }

  refresh(): void {
    this.poller.kick();
  }

  opened(conversationId: ChatConversationId): void {
    this.poller.opened(conversationId);
  }

  private async begin(): Promise<void> {
    const connecting = this.link.connect();
    await this.directory.start();
    await this.settled(connecting);
    if (this.stopped) {
      return;
    }
    this.poller.start();
  }

  private settled(connecting: Promise<void>): Promise<void> {
    if (this.stopped) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const timer = this.deps.timers.after(this.deps.cadence.liveWaitMs, resolve);
      this.waiting = timer;
      void connecting.then(() => {
        timer.cancel();
        resolve();
      });
    });
  }

  private receive(event: ChatLiveEvent): void {
    if (event.type === 'resync') {
      this.poller.catchUp();
      return;
    }
    if (event.type === 'conversationsChanged') {
      this.directory.refreshConversations();
      return;
    }
    this.queue.push(event);
  }

  private recover(event: ChatContentEvent, error: unknown): void {
    this.deps.logger.warn('Failed to apply a live chat event', { type: event.type, error });
    if (event.type === 'membersChanged' || event.type === 'emojiChanged') {
      return;
    }
    const externalId = event.type === 'message' ? event.message.externalId : event.externalId;
    this.poller.recheck(chatConversationId(this.connectionId, externalId));
  }
}
