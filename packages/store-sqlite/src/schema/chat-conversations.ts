import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { chatConnections } from './chat-connections';

export const chatConversations = sqliteTable(
  'chat_conversations',
  {
    id: text('id').primaryKey(),
    connectionId: text('connection_id')
      .notNull()
      .references(() => chatConnections.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    topic: text('topic'),
    memberId: text('member_id'),
    muted: integer('muted', { mode: 'boolean' }).notNull(),
    archived: integer('archived', { mode: 'boolean' }).notNull(),
    visible: integer('visible', { mode: 'boolean' }).notNull().default(false),
    lastReadTs: text('last_read_ts'),
    latestTs: text('latest_ts'),
    latestSentAt: text('latest_sent_at'),
    latestSentAtTs: integer('latest_sent_at_ts'),
    latestAuthorName: text('latest_author_name'),
    latestText: text('latest_text'),
    unreadCount: integer('unread_count').notNull().default(0),
    mentionCount: integer('mention_count').notNull().default(0),
  },
  (table) => [
    index('chat_conversations_order_idx').on(table.latestTs, table.id),
    index('chat_conversations_connection_order_idx').on(
      table.connectionId,
      table.latestTs,
      table.id,
    ),
  ],
);

export type ChatConversationRow = typeof chatConversations.$inferSelect;
