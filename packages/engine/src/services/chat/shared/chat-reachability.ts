import type { ChatConnectionId } from '@relay/shared/domain';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatTimerHandle, ChatTimers } from './chat-timers';

export const CHAT_LOST_AFTER_MS = 1_000;
export const CHAT_RETRY_MS = 10_000;

export type ChatReachabilityProbe = (id: ChatConnectionId) => Promise<unknown>;

export class ChatReachability {
  private readonly waiting = new Map<ChatConnectionId, ChatTimerHandle>();
  private readonly unreachable = new Set<ChatConnectionId>();
  private probe: ChatReachabilityProbe = () => Promise.resolve();

  constructor(
    private readonly deps: Pick<ChatDeps, 'events' | 'logger'>,
    private readonly timers: ChatTimers,
  ) {}

  probeWith(probe: ChatReachabilityProbe): void {
    this.probe = probe;
  }

  isLost(id: ChatConnectionId): boolean {
    return this.unreachable.has(id);
  }

  lost(id: ChatConnectionId): void {
    if (this.unreachable.has(id) || this.waiting.has(id)) {
      return;
    }
    this.wait(id, CHAT_LOST_AFTER_MS, () => {
      this.unreachable.add(id);
      this.announce(id);
      this.retryLater(id);
    });
  }

  reached(id: ChatConnectionId): void {
    this.settle(id);
    if (!this.unreachable.delete(id)) {
      return;
    }
    this.announce(id);
  }

  forget(id: ChatConnectionId): void {
    this.settle(id);
    this.unreachable.delete(id);
  }

  clear(): void {
    [...this.waiting.keys()].forEach((id) => {
      this.settle(id);
    });
    this.unreachable.clear();
  }

  private retryLater(id: ChatConnectionId): void {
    if (!this.unreachable.has(id) || this.waiting.has(id)) {
      return;
    }
    this.wait(id, CHAT_RETRY_MS, () => {
      void this.probe(id)
        .catch(() => undefined)
        .then(() => {
          this.retryLater(id);
        });
    });
  }

  private wait(id: ChatConnectionId, delayMs: number, then: () => void): void {
    const timer = this.timers.after(delayMs, () => {
      this.waiting.delete(id);
      then();
    });
    this.waiting.set(id, timer);
  }

  private settle(id: ChatConnectionId): void {
    this.waiting.get(id)?.cancel();
    this.waiting.delete(id);
  }

  private announce(connectionId: ChatConnectionId): void {
    this.deps.events
      .publish({ type: 'connection.changed', connectionId })
      .catch((error: unknown) => {
        this.deps.logger.warn('Failed to announce the chat reachability', { connectionId, error });
      });
  }
}
