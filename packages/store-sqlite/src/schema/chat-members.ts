import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { chatConnections } from './chat-connections';

export const chatMembers = sqliteTable(
  'chat_members',
  {
    connectionId: text('connection_id')
      .notNull()
      .references(() => chatConnections.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    isBot: integer('is_bot', { mode: 'boolean' }).notNull(),
    isSelf: integer('is_self', { mode: 'boolean' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.connectionId, table.id] })],
);

export type ChatMemberRow = typeof chatMembers.$inferSelect;
