import type { ChatConversation, ChatConversationId, ChatTs } from '@relay/shared/domain';
import type { ChatConversationActivity, ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { KeyedSerializer } from '../../shared/keyed-serializer';
import { isRetained, retentionCutoff } from './chat-retention-window';
import { laterChatTs } from './chat-ts';

const latestOf = (message: ChatMessageRecord | null): ChatConversation['latest'] => {
  if (message === null) {
    return null;
  }
  const { authorName, text, ts, sentAt } = message;
  return { authorName, text, ts, sentAt };
};

const isSame = (
  conversation: ChatConversation,
  activity: Required<ChatConversationActivity>,
): boolean =>
  conversation.lastReadTs === activity.lastReadTs &&
  conversation.unreadCount === activity.unreadCount &&
  conversation.mentionCount === activity.mentionCount &&
  conversation.latest?.ts === activity.latest?.ts &&
  conversation.latest?.text === activity.latest?.text &&
  conversation.latest?.authorName === activity.latest?.authorName;

export class ChatActivity {
  private readonly serializer = new KeyedSerializer();

  constructor(private readonly deps: Pick<ChatDeps, 'repositories' | 'events' | 'clock'>) {}

  refresh(id: ChatConversationId, readUpTo: ChatTs | null = null): Promise<boolean> {
    return this.serializer.run(id, () => this.recompute(id, readUpTo));
  }

  private async recompute(id: ChatConversationId, readUpTo: ChatTs | null): Promise<boolean> {
    const { conversations, messages } = this.deps.repositories;
    const conversation = await conversations.findById(id);
    if (conversation === null) {
      return false;
    }
    const lastReadTs = laterChatTs(conversation.lastReadTs, readUpTo);
    const latest = latestOf(await messages.latest(id)) ?? this.expired(conversation.latest);
    const counts = await messages.countUnread(id, lastReadTs);
    const activity = { lastReadTs, latest, ...counts };
    if (isSame(conversation, activity)) {
      return false;
    }
    await conversations.recordActivity(id, activity);
    await this.deps.events.publish({ type: 'conversation.changed', conversationId: id });
    return true;
  }

  async noteExpiredLatest(
    id: ChatConversationId,
    message: Pick<ChatMessageRecord, 'authorName' | 'ts' | 'sentAt'>,
  ): Promise<void> {
    const conversation = await this.deps.repositories.conversations.findById(id);
    if (conversation === null || conversation.latest !== null) {
      return;
    }
    const { authorName, ts, sentAt } = message;
    await this.deps.repositories.conversations.recordActivity(id, {
      latest: { authorName, ts, sentAt, text: '' },
    });
    await this.deps.events.publish({ type: 'conversation.changed', conversationId: id });
  }

  private expired(latest: ChatConversation['latest']): ChatConversation['latest'] {
    if (latest === null || isRetained(latest, retentionCutoff(this.deps.clock))) {
      return null;
    }
    return { ...latest, text: '' };
  }
}
