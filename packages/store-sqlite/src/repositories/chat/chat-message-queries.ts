import type { ChatMessagePageQuery, ChatMessageSearchQuery } from '@relay/engine';
import type { ChatConversationId, ChatTs } from '@relay/shared/domain';
import { and, asc, count, desc, eq, getTableColumns, gt, inArray, lt, sum } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import { chatConversations, chatMessages } from '../../schema';
import { chatMessagesFts, matchesChatText } from './chat-messages-fts';

const inChannelOf = (conversationId: ChatConversationId) =>
  and(eq(chatMessages.conversationId, conversationId), eq(chatMessages.inChannel, true));

export const channelPageQuery = (db: RelayDb, query: ChatMessagePageQuery) =>
  db
    .select()
    .from(chatMessages)
    .where(
      and(
        inChannelOf(query.conversationId),
        query.before === null ? undefined : lt(chatMessages.ts, query.before),
      ),
    )
    .orderBy(desc(chatMessages.ts))
    .limit(query.limit);

export const threadQuery = (db: RelayDb, conversationId: ChatConversationId, threadTs: ChatTs) =>
  db
    .select()
    .from(chatMessages)
    .where(and(eq(chatMessages.conversationId, conversationId), eq(chatMessages.rootTs, threadTs)))
    .orderBy(asc(chatMessages.ts));

export const unreadQuery = (
  db: RelayDb,
  conversationId: ChatConversationId,
  after: ChatTs | null,
) =>
  db
    .select({
      unreadCount: count(),
      mentionCount: sum(chatMessages.mentionsSelf).mapWith(Number),
    })
    .from(chatMessages)
    .where(
      and(
        inChannelOf(conversationId),
        after === null ? undefined : gt(chatMessages.ts, after),
        eq(chatMessages.isOwn, false),
        eq(chatMessages.isSystem, false),
      ),
    );

export const searchQuery = (
  db: RelayDb,
  match: string,
  { connectionIds, limit }: ChatMessageSearchQuery,
) =>
  db
    .select(getTableColumns(chatMessages))
    .from(chatMessages)
    .innerJoin(chatConversations, eq(chatConversations.id, chatMessages.conversationId))
    .where(
      and(
        inArray(
          chatMessages.seq,
          db
            .select({ rowid: chatMessagesFts.rowid })
            .from(chatMessagesFts)
            .where(matchesChatText(match)),
        ),
        inArray(chatConversations.connectionId, [...connectionIds]),
      ),
    )
    .orderBy(desc(chatMessages.ts), desc(chatMessages.id))
    .limit(limit);
