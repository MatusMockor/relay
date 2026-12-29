import { primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { chatConnections } from './chat-connections';

export const chatEmoji = sqliteTable(
  'chat_emoji',
  {
    connectionId: text('connection_id')
      .notNull()
      .references(() => chatConnections.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    url: text('url').notNull(),
  },
  (table) => [primaryKey({ columns: [table.connectionId, table.name] })],
);

export type ChatEmojiRow = typeof chatEmoji.$inferSelect;
