import {
  type ChatConversation,
  type ChatConversationId,
  type ChatMessageId,
  type ChatTs,
  compareChatTs,
  isChatThreadOnly,
} from '@relay/shared/domain';
import type { ChatMessageRecord, RemoteChatMessage } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { isThreadReply } from './chat-threading';
import { laterChatTs } from './chat-ts';

export const MAX_AWAITING_REPLIES = 500;

export type ThreadReads = ReadonlyMap<ChatTs, ChatTs>;

export interface RepliesAfterReading {
  readonly saved: readonly ChatMessageRecord[];
  readonly hasReadReplies: boolean;
}

const threadPositions = (
  messages: readonly RemoteChatMessage[],
  records: readonly ChatMessageRecord[],
): (readonly [ChatTs, ChatTs])[] => [
  ...messages.flatMap(({ ts, threadReadTs }) =>
    threadReadTs === null ? [] : [[ts, threadReadTs] as const],
  ),
  ...records.flatMap(({ ts, threadTs, isOwn }) =>
    threadTs === null || !isOwn ? [] : [[threadTs, ts] as const],
  ),
];

export const threadReadsOf = (
  messages: readonly RemoteChatMessage[],
  records: readonly ChatMessageRecord[],
): ThreadReads => {
  const reads = new Map<ChatTs, ChatTs>();
  threadPositions(messages, records).forEach(([threadTs, ts]) => {
    reads.set(threadTs, laterChatTs(reads.get(threadTs) ?? null, ts) ?? ts);
  });
  return reads;
};

export const ownThreadsOf = (messages: readonly RemoteChatMessage[]): ReadonlySet<ChatTs> =>
  new Set(
    messages.flatMap(({ threadTs, threadIsOwn }) =>
      threadTs !== null && threadIsOwn ? [threadTs] : [],
    ),
  );

const isCoveredByChannel = (message: ChatMessageRecord, { kind }: ChatConversation): boolean =>
  !isChatThreadOnly(message) && (message.mentionsSelf || kind === 'direct' || kind === 'group');

export class ChatAwaitingReplies {
  constructor(private readonly deps: Pick<ChatDeps, 'repositories'>) {}

  async arrived(
    message: ChatMessageRecord,
    conversation: ChatConversation,
    ownThreads: ReadonlySet<ChatTs>,
  ): Promise<ChatMessageRecord> {
    const { ts, threadTs, isOwn, isSystem, mentionsSelf } = message;
    if (threadTs === null || !isThreadReply(message) || isOwn || isSystem) {
      return message;
    }
    if (isCoveredByChannel(message, conversation) || (conversation.muted && !mentionsSelf)) {
      return message;
    }
    const thread = await this.deps.repositories.messages.thread(conversation.id, threadTs);
    const own = thread.filter((known) => known.isOwn);
    if (own.some((answer) => compareChatTs(answer.ts, ts) > 0)) {
      return message;
    }
    const awaitsOwner =
      mentionsSelf || conversation.kind === 'direct' || ownThreads.has(threadTs) || own.length > 0;
    return { ...message, awaitsOwner };
  }

  async afterReading(
    conversationId: ChatConversationId,
    changed: readonly ChatMessageRecord[],
    reads: ThreadReads,
  ): Promise<RepliesAfterReading> {
    if (reads.size === 0) {
      return { saved: changed, hasReadReplies: false };
    }
    const waiting = await this.deps.repositories.messages.awaitingReplies({
      conversationId,
      limit: MAX_AWAITING_REPLIES,
    });
    const read = waiting.filter(({ ts, threadTs }) => {
      const readTs = reads.get(threadTs ?? ts);
      return readTs !== undefined && compareChatTs(ts, readTs) <= 0;
    });
    const saved = new Map<ChatMessageId, ChatMessageRecord>(
      changed.map((message) => [message.id, message]),
    );
    read.forEach((message) => {
      saved.set(message.id, { ...(saved.get(message.id) ?? message), awaitsOwner: false });
    });
    return { saved: [...saved.values()], hasReadReplies: read.length > 0 };
  }
}
