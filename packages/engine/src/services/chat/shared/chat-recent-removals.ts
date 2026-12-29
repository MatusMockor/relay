import type { ChatMessageId } from '@relay/shared/domain';
import type { Clock } from '../../../ports/clock';

const REMEMBER_MS = 10 * 60 * 1_000;

export class ChatRecentRemovals {
  private readonly removedAt = new Map<ChatMessageId, number>();

  constructor(private readonly clock: Clock) {}

  add(ids: readonly ChatMessageId[]): void {
    const now = this.clock.now().getTime();
    this.forgetBefore(now - REMEMBER_MS);
    ids.forEach((id) => this.removedAt.set(id, now));
  }

  has(id: ChatMessageId): boolean {
    const removedAt = this.removedAt.get(id);
    return removedAt !== undefined && removedAt >= this.clock.now().getTime() - REMEMBER_MS;
  }

  private forgetBefore(time: number): void {
    [...this.removedAt]
      .filter(([, removedAt]) => removedAt < time)
      .forEach(([id]) => this.removedAt.delete(id));
  }
}
