import type { ChatConnectionId } from '@relay/shared/domain';
import { and, desc, eq, gt } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import { chatConversations } from '../../schema';

export const conversationListQuery = (db: RelayDb, connectionId: ChatConnectionId | null) =>
  db
    .select()
    .from(chatConversations)
    .where(connectionId === null ? undefined : eq(chatConversations.connectionId, connectionId))
    .orderBy(desc(chatConversations.latestTs), desc(chatConversations.id));

export const unreadConversationsQuery = (db: RelayDb) =>
  db
    .select()
    .from(chatConversations)
    .where(and(gt(chatConversations.unreadCount, 0), eq(chatConversations.archived, false)));
