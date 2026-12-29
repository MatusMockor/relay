import { type ChatMessageBatch, type ChatMessageRecord, ValidationError } from '@relay/engine';
import { and, eq, inArray } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import { toChatMessageRow } from '../../mappers/chat-message-mapper';
import { chatMessages } from '../../schema';
import { chunked } from '../chunked';
import { writeChatSyncState } from './chat-sync-state-writer';

const assertOneConversation = (batch: ChatMessageBatch): void => {
  const ids = [
    ...batch.messages.map((message) => message.conversationId),
    ...(batch.syncState === null ? [] : [batch.syncState.conversationId]),
  ];
  if (ids.some((id) => id !== batch.conversationId)) {
    throw new ValidationError('The chat batch mixes several conversations');
  }
};

const writeMessage = (db: RelayDb, message: ChatMessageRecord): void => {
  const row = toChatMessageRow(message);
  const { id: _id, ...changes } = row;
  db.insert(chatMessages)
    .values(row)
    .onConflictDoUpdate({ target: chatMessages.id, set: changes })
    .run();
};

export const writeChatMessageBatch = (db: RelayDb, batch: ChatMessageBatch): void => {
  assertOneConversation(batch);
  batch.messages.forEach((message) => {
    writeMessage(db, message);
  });
  chunked(batch.removedIds).forEach((ids) => {
    db.delete(chatMessages)
      .where(
        and(eq(chatMessages.conversationId, batch.conversationId), inArray(chatMessages.id, ids)),
      )
      .run();
  });
  if (batch.syncState === null) {
    return;
  }
  writeChatSyncState(db, batch.syncState);
};
