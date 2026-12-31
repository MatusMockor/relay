import type { ChatMessageRecord } from '@relay/engine';
import { ChatMessageSchema } from '@relay/shared/domain';
import type { ChatMessageInsert, ChatMessageRow } from '../schema';
import { toTimestamp } from './timestamp';

const isInChannel = (message: ChatMessageRecord): boolean =>
  message.threadTs === null || message.threadTs === message.ts || message.alsoInChannel;

export const toChatMessageRecord = (row: ChatMessageRow): ChatMessageRecord => ({
  ...ChatMessageSchema.parse(row),
  mentionsSelf: row.mentionsSelf,
  awaitsOwner: row.awaitsOwner,
});

export const toChatMessageRow = (message: ChatMessageRecord): ChatMessageInsert => ({
  id: message.id,
  conversationId: message.conversationId,
  ts: message.ts,
  threadTs: message.threadTs,
  rootTs: message.threadTs ?? message.ts,
  inChannel: isInChannel(message),
  authorId: message.authorId,
  authorName: message.authorName,
  authorAvatarUrl: message.authorAvatarUrl,
  sentAt: message.sentAt,
  sentAtTs: toTimestamp(message.sentAt),
  editedAt: message.editedAt,
  text: message.text,
  blocks: message.blocks,
  reactions: message.reactions,
  files: message.files,
  replyCount: message.replyCount,
  latestReplyAt: message.latestReplyAt,
  isOwn: message.isOwn,
  isSystem: message.isSystem,
  alsoInChannel: message.alsoInChannel,
  mentionsSelf: message.mentionsSelf,
  awaitsOwner: message.awaitsOwner,
});
