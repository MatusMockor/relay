import { index, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { chatConversations } from './chat-conversations';

export const chatThreadReads = sqliteTable(
  'chat_thread_reads',
  {
    conversationId: text('conversation_id')
      .notNull()
      .references(() => chatConversations.id, { onDelete: 'cascade' }),
    rootTs: text('root_ts').notNull(),
    lastReadTs: text('last_read_ts').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.rootTs] }),
    index('chat_thread_reads_position_idx').on(table.lastReadTs),
  ],
);
