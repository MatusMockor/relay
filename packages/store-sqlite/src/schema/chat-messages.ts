import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { chatConversations } from './chat-conversations';

export const chatMessages = sqliteTable(
  'chat_messages',
  {
    seq: integer('seq').primaryKey(),
    id: text('id').notNull().unique(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => chatConversations.id, { onDelete: 'cascade' }),
    ts: text('ts').notNull(),
    threadTs: text('thread_ts'),
    rootTs: text('root_ts').notNull(),
    inChannel: integer('in_channel', { mode: 'boolean' }).notNull(),
    authorId: text('author_id'),
    authorName: text('author_name').notNull(),
    authorAvatarUrl: text('author_avatar_url'),
    sentAt: text('sent_at').notNull(),
    sentAtTs: integer('sent_at_ts').notNull(),
    editedAt: text('edited_at'),
    text: text('text').notNull(),
    blocks: text('blocks', { mode: 'json' }).notNull(),
    reactions: text('reactions', { mode: 'json' }).notNull(),
    files: text('files', { mode: 'json' }).notNull(),
    replyCount: integer('reply_count').notNull(),
    latestReplyAt: text('latest_reply_at'),
    isOwn: integer('is_own', { mode: 'boolean' }).notNull(),
    isSystem: integer('is_system', { mode: 'boolean' }).notNull(),
    alsoInChannel: integer('also_in_channel', { mode: 'boolean' }).notNull(),
    mentionsSelf: integer('mentions_self', { mode: 'boolean' }).notNull(),
    awaitsOwner: integer('awaits_owner', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    index('chat_messages_channel_idx').on(table.conversationId, table.inChannel, table.ts),
    index('chat_messages_thread_idx').on(table.conversationId, table.rootTs, table.ts),
    index('chat_messages_awaiting_idx').on(table.awaitsOwner, table.ts),
    index('chat_messages_sent_idx').on(table.sentAtTs),
  ],
);

export type ChatMessageRow = typeof chatMessages.$inferSelect;
export type ChatMessageInsert = Omit<typeof chatMessages.$inferInsert, 'seq'>;
