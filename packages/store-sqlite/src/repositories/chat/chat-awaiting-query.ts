import type { ChatAwaitingRepliesQuery } from '@relay/engine';
import type { ChatConversationId } from '@relay/shared/domain';
import { and, desc, eq, getTableColumns, gt, inArray, isNull, notExists, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import type { RelayDb } from '../../database/sqlite-database';
import { chatConversations, chatMessages } from '../../schema';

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

export const awaitingRepliesQuery = (
  db: RelayDb,
  { conversationId, limit }: ChatAwaitingRepliesQuery,
) =>
  db
    .select()
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.awaitsOwner, true),
        conversationId === null ? undefined : eq(chatMessages.conversationId, conversationId),
      ),
    )
    .orderBy(desc(chatMessages.ts))
    .limit(limit);
