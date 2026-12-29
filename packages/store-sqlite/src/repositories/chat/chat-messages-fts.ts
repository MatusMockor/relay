import { type SQL, sql } from 'drizzle-orm';
import { integer, sqliteTable } from 'drizzle-orm/sqlite-core';

export const chatMessagesFts = sqliteTable('chat_messages_fts', { rowid: integer('rowid') });

export const matchesChatText = (match: string): SQL => sql`${chatMessagesFts} match ${match}`;
