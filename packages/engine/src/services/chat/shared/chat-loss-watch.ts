import type { ChatConnectionId } from '@relay/shared/domain';
import type { ChatTimerHandle, ChatTimers } from './chat-timers';

export interface ChatLossWatchOptions {
  readonly lostAfterMs: number;
  readonly onLost: (id: ChatConnectionId) => void;
  readonly onFound: (id: ChatConnectionId) => void;
}

export class ChatLossWatch {
  private readonly waiting = new Map<ChatConnectionId, ChatTimerHandle>();
  private readonly lost = new Set<ChatConnectionId>();

  constructor(
    private readonly timers: ChatTimers,
    private readonly options: ChatLossWatchOptions,
  ) {}

  has(id: ChatConnectionId): boolean {
    return this.lost.has(id);
  }

  report(id: ChatConnectionId): void {
    if (this.lost.has(id) || this.waiting.has(id)) {
      return;
    }
    const timer = this.timers.after(this.options.lostAfterMs, () => {
      this.waiting.delete(id);
      this.lost.add(id);
      this.options.onLost(id);
    });
    this.waiting.set(id, timer);
  }

  settle(id: ChatConnectionId): void {
    if (this.forget(id)) {
      this.options.onFound(id);
    }
  }

  forget(id: ChatConnectionId): boolean {
    this.waiting.get(id)?.cancel();
    this.waiting.delete(id);
    return this.lost.delete(id);
  }

  clear(): void {
    this.waiting.forEach((timer) => {
      timer.cancel();
    });
    this.waiting.clear();
    this.lost.clear();
  }
}
