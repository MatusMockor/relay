import type { ChatConversationId } from '@relay/shared/domain';
import {
  and,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNull,
  max,
  notExists,
  or,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import type { RelayDb } from '../../database/sqlite-database';
import { chatConnections, chatConversations, chatMessages } from '../../schema';

const candidate = alias(chatMessages, 'candidate');
const answer = alias(chatMessages, 'answer');

const ownAfterCandidate = and(
  eq(answer.conversationId, candidate.conversationId),
  eq(answer.isOwn, true),
  gt(answer.ts, candidate.ts),
);

const isUnanswered = (db: RelayDb) =>
  and(
    notExists(
      db
        .select({ seq: answer.seq })
        .from(answer)
        .where(and(ownAfterCandidate, eq(answer.inChannel, true))),
    ),
    notExists(
      db
        .select({ seq: answer.seq })
        .from(answer)
        .where(and(ownAfterCandidate, eq(answer.rootTs, candidate.rootTs))),
    ),
  );

const latestCandidate = (db: RelayDb, mentionsOnly: boolean) =>
  db
    .select({ seq: candidate.seq })
    .from(candidate)
    .where(
      and(
        eq(candidate.conversationId, chatConversations.id),
        eq(candidate.inChannel, true),
        or(isNull(chatConversations.lastReadTs), gt(candidate.ts, chatConversations.lastReadTs)),
        eq(candidate.isOwn, false),
        eq(candidate.isSystem, false),
        mentionsOnly ? eq(candidate.mentionsSelf, true) : undefined,
        isUnanswered(db),
      ),
    )
    .orderBy(desc(candidate.ts))
    .limit(1);

export const awaitingQuery = (
  db: RelayDb,
  conversationIds: readonly ChatConversationId[],
  mentionsOnly: boolean,
) =>
  db
    .select(getTableColumns(chatMessages))
    .from(chatConversations)
    .innerJoin(chatMessages, eq(chatMessages.seq, latestCandidate(db, mentionsOnly)))
    .where(inArray(chatConversations.id, [...conversationIds]));

const isInReach = and(
  eq(chatConversations.archived, false),
  or(eq(chatConnections.showAll, true), eq(chatConversations.visible, true)),
  or(eq(chatConversations.muted, false), eq(chatMessages.mentionsSelf, true)),
  or(
    eq(chatMessages.inChannel, false),
    isNull(chatConversations.lastReadTs),
    gt(chatMessages.ts, chatConversations.lastReadTs),
  ),
);

const repliesInReach = (db: RelayDb) =>
  db
    .select({
      seq: chatMessages.seq,
      conversationId: chatMessages.conversationId,
      rootTs: chatMessages.rootTs,
      newestTs: max(chatMessages.ts).as('newest_ts'),
    })
    .from(chatMessages)
    .innerJoin(chatConversations, eq(chatConversations.id, chatMessages.conversationId))
    .innerJoin(chatConnections, eq(chatConnections.id, chatConversations.connectionId))
    .where(and(eq(chatMessages.awaitsOwner, true), isInReach));

const newestThreads = (db: RelayDb, limit: number) =>
  repliesInReach(db)
    .groupBy(chatMessages.conversationId, chatMessages.rootTs)
    .orderBy(desc(max(chatMessages.ts)))
    .limit(limit)
    .as('newest_threads');

const newestReplies = (db: RelayDb) =>
  repliesInReach(db)
    .groupBy(chatMessages.conversationId, chatMessages.rootTs, chatMessages.mentionsSelf)
    .as('newest_replies');

export const awaitingRepliesQuery = (db: RelayDb, threadLimit: number) => {
  const threads = newestThreads(db, threadLimit);
  const replies = newestReplies(db);
  return db
    .select(getTableColumns(chatMessages))
    .from(threads)
    .innerJoin(
      replies,
      and(eq(replies.conversationId, threads.conversationId), eq(replies.rootTs, threads.rootTs)),
    )
    .innerJoin(chatMessages, eq(chatMessages.seq, replies.seq))
    .orderBy(desc(chatMessages.ts));
};
