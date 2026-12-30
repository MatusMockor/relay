import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { chatConversations } from './chat-conversations';

export const chatSyncStates = sqliteTable('chat_sync_states', {
  conversationId: text('conversation_id')
    .primaryKey()
    .references(() => chatConversations.id, { onDelete: 'cascade' }),
  newestTs: text('newest_ts'),
  oldestTs: text('oldest_ts'),
  historyComplete: integer('history_complete', { mode: 'boolean' }).notNull(),
  syncedAt: text('synced_at').notNull(),
});

export type ChatSyncStateRow = typeof chatSyncStates.$inferSelect;
