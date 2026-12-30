import type { ChatMessageRecord } from '@relay/engine';
import type { NodeSqliteDatabase } from '../../src';

export const insertLegacyChatMessage = (
  database: NodeSqliteDatabase,
  message: ChatMessageRecord,
): void => {
  const row = {
    id: message.id,
    conversation_id: message.conversationId,
    ts: message.ts,
    thread_ts: message.threadTs,
    root_ts: message.threadTs ?? message.ts,
    in_channel: Number(message.threadTs === null || message.alsoInChannel),
    author_id: message.authorId,
    author_name: message.authorName,
    author_avatar_url: message.authorAvatarUrl,
    sent_at: message.sentAt,
    sent_at_ts: Date.parse(message.sentAt),
    edited_at: message.editedAt,
    text: message.text,
    blocks: JSON.stringify(message.blocks),
    reactions: JSON.stringify(message.reactions),
    files: JSON.stringify(message.files),
    reply_count: message.replyCount,
    latest_reply_at: message.latestReplyAt,
    is_own: Number(message.isOwn),
    is_system: Number(message.isSystem),
    also_in_channel: Number(message.alsoInChannel),
    mentions_self: Number(message.mentionsSelf),
  };
  const columns = Object.keys(row);
  database.sqlite
    .prepare(
      `insert into chat_messages (${columns.join(', ')}) values (${columns.map((column) => `@${column}`).join(', ')})`,
    )
    .run(row);
};
