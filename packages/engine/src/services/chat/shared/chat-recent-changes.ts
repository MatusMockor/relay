import type { ChatMessageId } from '@relay/shared/domain';
import type { Clock } from '../../../ports/clock';

const REMEMBER_MS = 10 * 60 * 1_000;

interface Change {
  readonly at: number;
  readonly position: number;
}

export class ChatRecentChanges {
  private readonly changes = new Map<ChatMessageId, Change>();
  private current = 0;

  constructor(private readonly clock: Clock) {}

  position(): number {
    return this.current;
  }

  add(ids: readonly ChatMessageId[]): void {
    const at = this.clock.now().getTime();
    this.forgetBefore(at - REMEMBER_MS);
    this.current += 1;
    ids.forEach((id) => this.changes.set(id, { at, position: this.current }));
  }

  has(id: ChatMessageId): boolean {
    const change = this.changes.get(id);
    return change !== undefined && change.at >= this.clock.now().getTime() - REMEMBER_MS;
  }

  changedAfter(id: ChatMessageId, position: number): boolean {
    return (this.changes.get(id)?.position ?? 0) > position;
  }

  private forgetBefore(time: number): void {
    [...this.changes].filter(([, { at }]) => at < time).forEach(([id]) => this.changes.delete(id));
  }
}
