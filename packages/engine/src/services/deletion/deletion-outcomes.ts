import type { MessageId, ThreadId } from '@relay/shared/domain';

export type MessageOutcome = 'deleted' | 'kept' | 'unknown';

const RANK: Readonly<Record<MessageOutcome, number>> = { deleted: 0, kept: 1, unknown: 2 };

export class DeletionOutcomes {
  private readonly outcomes = new Map<MessageId, MessageOutcome>();
  private readonly touched = new Set<ThreadId>();
  failure: unknown = null;

  mark(messageIds: readonly MessageId[], outcome: MessageOutcome): void {
    for (const messageId of messageIds) {
      const known = this.outcomes.get(messageId);
      if (known === undefined || RANK[outcome] > RANK[known]) {
        this.outcomes.set(messageId, outcome);
      }
    }
  }

  settle(messageIds: readonly MessageId[], outcome: MessageOutcome): void {
    messageIds.forEach((messageId) => this.outcomes.set(messageId, outcome));
  }

  touch(threadIds: readonly ThreadId[]): void {
    threadIds.forEach((threadId) => this.touched.add(threadId));
  }

  deletedIds(): MessageId[] {
    return [...this.outcomes].flatMap(([id, outcome]) => (outcome === 'deleted' ? [id] : []));
  }

  touchedThreads(): ThreadId[] {
    return [...this.touched];
  }

  count(messageIds: readonly MessageId[], outcome: MessageOutcome): number {
    return messageIds.filter((messageId) => this.outcomes.get(messageId) === outcome).length;
  }
}
