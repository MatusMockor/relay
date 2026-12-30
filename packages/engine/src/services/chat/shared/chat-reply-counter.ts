import { chatMessageId, type ChatMessageId } from '@relay/shared/domain';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { isThreadReply } from './chat-threading';

const isAfterLatest = (
  { latestReplyAt }: ChatMessageRecord,
  { sentAt }: ChatMessageRecord,
): boolean => latestReplyAt === null || Date.parse(sentAt) > Date.parse(latestReplyAt);

const withReply = (root: ChatMessageRecord, reply: ChatMessageRecord): ChatMessageRecord => {
  const latestReplyAt = isAfterLatest(root, reply) ? reply.sentAt : root.latestReplyAt;
  return { ...root, replyCount: root.replyCount + 1, latestReplyAt };
};

export class ChatReplyCounter {
  constructor(private readonly deps: Pick<ChatDeps, 'repositories'>) {}

  async count(
    changed: Map<ChatMessageId, ChatMessageRecord>,
    reply: ChatMessageRecord | null,
  ): Promise<void> {
    if (reply?.threadTs == null || !isThreadReply(reply)) {
      return;
    }
    const rootId = chatMessageId(reply.conversationId, reply.threadTs);
    const root = changed.get(rootId) ?? (await this.find(rootId));
    if (root === null) {
      return;
    }
    if (await this.isCounted(root, reply)) {
      return;
    }
    changed.set(rootId, withReply(root, reply));
  }

  async rootsWithout(replies: readonly ChatMessageRecord[]): Promise<ChatMessageRecord[]> {
    const roots: ChatMessageRecord[] = [];
    for (const reply of replies.filter(isThreadReply)) {
      const root =
        reply.threadTs === null
          ? null
          : await this.find(chatMessageId(reply.conversationId, reply.threadTs));
      roots.push(
        ...(root === null ? [] : [{ ...root, replyCount: Math.max(0, root.replyCount - 1) }]),
      );
    }
    return roots;
  }

  private async isCounted(root: ChatMessageRecord, reply: ChatMessageRecord): Promise<boolean> {
    if (isAfterLatest(root, reply)) {
      return false;
    }
    const thread = await this.deps.repositories.messages.thread(root.conversationId, root.ts);
    return thread.filter(isThreadReply).length < root.replyCount;
  }

  private find(id: ChatMessageId): Promise<ChatMessageRecord | null> {
    return this.deps.repositories.messages.findById(id);
  }
}
