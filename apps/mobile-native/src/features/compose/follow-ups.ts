import type { MailClient } from '@relay/client';
import { actionStartsOf } from '@relay/client/mobile';
import type { ThreadAction, ThreadId } from '@relay/shared';

interface FollowUp {
  readonly threadId: ThreadId | null;
  readonly starts: number;
}

export class FollowUps {
  private readonly running = new Map<string, FollowUp>();

  has(id: string): boolean {
    return this.running.has(id);
  }

  async run<T>(
    id: string,
    client: MailClient,
    threadId: ThreadId | null,
    work: () => Promise<T>,
  ): Promise<T | null> {
    if (this.running.has(id)) {
      return null;
    }
    const starts = threadId === null ? 0 : actionStartsOf(client, threadId);
    this.running.set(id, { threadId, starts });
    try {
      return await work();
    } finally {
      this.running.delete(id);
    }
  }

  ownArchives(client: MailClient, threadId: ThreadId, action: ThreadAction): ReadonlySet<string> {
    if (action.type !== 'archive') {
      return new Set();
    }
    const starts = actionStartsOf(client, threadId);
    const own = [...this.running].filter(
      ([, followUp]) => followUp.threadId === threadId && followUp.starts === starts,
    );
    return new Set(own.map(([id]) => id));
  }
}
