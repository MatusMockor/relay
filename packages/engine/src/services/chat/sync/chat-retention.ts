import type { ChatDeps } from '../../../ports/chat';
import type { ChatActivity } from '../shared/chat-activity';
import { isRetained, retentionCutoff, retentionCutoffTs } from '../shared/chat-retention-window';

export class ChatRetention {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events' | 'clock'>,
    private readonly activity: ChatActivity,
  ) {}

  async prune(): Promise<number> {
    const { conversations, messages, threadReads } = this.deps.repositories;
    const cutoff = retentionCutoff(this.deps.clock);
    const before = await conversations.list();
    const removed = await messages.prune(cutoff.toISOString());
    await threadReads.prune(retentionCutoffTs(this.deps.clock));
    for (const { id, latest, unreadCount } of before) {
      if (removed > 0 && unreadCount > 0) {
        await this.activity.refresh(id);
      }
      if (latest !== null && latest.text !== '' && !isRetained(latest, cutoff)) {
        await this.deps.events.publish({ type: 'conversation.changed', conversationId: id });
      }
    }
    return removed;
  }
}
