import type { ChatSyncState, ChatSyncStateRepository } from '@relay/engine';
import type { ChatConnectionId, ChatConversationId } from '@relay/shared/domain';
import { asc, eq, getTableColumns } from 'drizzle-orm';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import { toChatSyncState } from '../../mappers/chat-directory-mapper';
import { chatConversations, chatSyncStates } from '../../schema';
import { writeChatSyncState } from './chat-sync-state-writer';

export class SqliteChatSyncStateRepository implements ChatSyncStateRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  find(conversationId: ChatConversationId): Promise<ChatSyncState | null> {
    return this.executor.read((db) => {
      const row = db
        .select()
        .from(chatSyncStates)
        .where(eq(chatSyncStates.conversationId, conversationId))
        .get();
      return row === undefined ? null : toChatSyncState(row);
    });
  }

  listByConnection(connectionId: ChatConnectionId): Promise<ChatSyncState[]> {
    return this.executor.read((db) =>
      db
        .select(getTableColumns(chatSyncStates))
        .from(chatSyncStates)
        .innerJoin(chatConversations, eq(chatConversations.id, chatSyncStates.conversationId))
        .where(eq(chatConversations.connectionId, connectionId))
        .orderBy(asc(chatSyncStates.conversationId))
        .all()
        .map(toChatSyncState),
    );
  }

  save(state: ChatSyncState): Promise<void> {
    return this.executor.execute((db) => {
      writeChatSyncState(db, state);
    });
  }

  delete(conversationId: ChatConversationId): Promise<void> {
    return this.executor.execute((db) => {
      db.delete(chatSyncStates).where(eq(chatSyncStates.conversationId, conversationId)).run();
    });
  }
}
