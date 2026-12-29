import type { ChatSessionControl, Logger } from '@relay/engine';
import {
  type ChatConnectionId,
  type ChatConversationId,
  parseChatConversationId,
} from '@relay/shared/domain';
import type { BackgroundWorker } from '../background/background-worker';
import type { ChatConnectionWorker } from './chat-connection-worker';

export interface ChatSessionPoolDeps {
  readonly runnable: () => Promise<readonly ChatConnectionId[]>;
  readonly createWorker: (connectionId: ChatConnectionId) => ChatConnectionWorker;
  readonly logger: Logger;
}

export class ChatSessionPool implements BackgroundWorker, ChatSessionControl {
  readonly name = 'chat-sessions';
  private readonly workers = new Map<ChatConnectionId, ChatConnectionWorker>();
  private readonly held = new Set<ChatConnectionId>();
  private active = false;
  private transition: Promise<void> = Promise.resolve();

  constructor(private readonly deps: ChatSessionPoolDeps) {}

  liveConnections(): ChatConnectionId[] {
    return [...this.workers].filter(([, worker]) => worker.isLive).map(([id]) => id);
  }

  start(): Promise<void> {
    this.active = true;
    return this.enqueue(() => this.align());
  }

  async stop(connectionId?: ChatConnectionId): Promise<void> {
    if (connectionId !== undefined) {
      this.held.add(connectionId);
      return this.enqueue(() => this.release(connectionId));
    }
    this.active = false;
    return this.enqueue(async () => {
      await Promise.all([...this.workers.keys()].map((id) => this.release(id)));
    });
  }

  reconcile(): void {
    this.inBackground(() => this.align());
  }

  restart(connectionId: ChatConnectionId): void {
    this.held.delete(connectionId);
    this.inBackground(async () => {
      await this.release(connectionId);
      await this.align();
    });
  }

  refresh(connectionId: ChatConnectionId): void {
    this.workers.get(connectionId)?.refresh();
  }

  opened(conversationId: ChatConversationId): void {
    const { connectionId } = parseChatConversationId(conversationId);
    this.workers.get(connectionId)?.opened(conversationId);
  }

  private async align(): Promise<void> {
    if (!this.active) {
      return;
    }
    const runnable = await this.deps.runnable();
    const wanted = new Set(runnable.filter((id) => !this.held.has(id)));
    const removed = [...this.workers.keys()].filter((id) => !wanted.has(id));
    await Promise.all(removed.map((id) => this.release(id)));
    [...wanted]
      .filter((id) => !this.workers.has(id))
      .forEach((id) => {
        this.launch(id);
      });
  }

  private launch(id: ChatConnectionId): void {
    if (!this.active) {
      return;
    }
    const worker = this.deps.createWorker(id);
    this.workers.set(id, worker);
    worker.start();
  }

  private async release(id: ChatConnectionId): Promise<void> {
    const worker = this.workers.get(id);
    this.workers.delete(id);
    await worker?.stop();
  }

  private inBackground(step: () => Promise<void>): void {
    this.enqueue(step).catch((error: unknown) => {
      this.deps.logger.warn('Failed to switch chat sessions', { error });
    });
  }

  private enqueue(step: () => Promise<void>): Promise<void> {
    const next = this.transition.then(step);
    this.transition = next.catch(() => undefined);
    return next;
  }
}
