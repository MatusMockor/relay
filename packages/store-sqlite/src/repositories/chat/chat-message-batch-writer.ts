import type { ChatMessageBatch, ChatMessageRecord } from '@relay/engine';
import { and, eq, inArray } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import { toChatMessageRow } from '../../mappers/chat-message-mapper';
import { chatMessages } from '../../schema';
import { chunked } from '../chunked';
import { assertBatchOwnership } from './chat-ownership';
import { writeChatSyncState } from './chat-sync-state-writer';

const writeMessage = (db: RelayDb, message: ChatMessageRecord): void => {
  const row = toChatMessageRow(message);
  const { id: _id, ...changes } = row;
  db.insert(chatMessages)
    .values(row)
    .onConflictDoUpdate({ target: chatMessages.id, set: changes })
    .run();
};

export const writeChatMessageBatch = (db: RelayDb, batch: ChatMessageBatch): void => {
  assertBatchOwnership(batch);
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
