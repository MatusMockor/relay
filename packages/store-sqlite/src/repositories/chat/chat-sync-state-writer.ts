import type { ChatSyncState } from '@relay/engine';
import type { RelayDb } from '../../database/sqlite-database';
import { toChatSyncStateRow } from '../../mappers/chat-directory-mapper';
import { chatSyncStates } from '../../schema';

export const writeChatSyncState = (db: RelayDb, state: ChatSyncState): void => {
  const row = toChatSyncStateRow(state);
  const { conversationId: _conversationId, ...changes } = row;
  db.insert(chatSyncStates)
    .values(row)
    .onConflictDoUpdate({ target: chatSyncStates.conversationId, set: changes })
    .run();
};
