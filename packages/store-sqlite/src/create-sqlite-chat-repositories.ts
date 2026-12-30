import type { ChatRepositories } from '@relay/engine';
import type { SqliteDatabase } from './database/sqlite-database';
import { QueuedExecutor } from './executor/queued-executor';
import { SqliteChatConnectionRepository } from './repositories/chat/sqlite-chat-connection-repository';
import { SqliteChatConversationRepository } from './repositories/chat/sqlite-chat-conversation-repository';
import { SqliteChatEmojiRepository } from './repositories/chat/sqlite-chat-emoji-repository';
import { SqliteChatMemberRepository } from './repositories/chat/sqlite-chat-member-repository';
import { SqliteChatMessageRepository } from './repositories/chat/sqlite-chat-message-repository';
import { SqliteChatSyncStateRepository } from './repositories/chat/sqlite-chat-sync-state-repository';
import { SqliteChatThreadReadRepository } from './repositories/chat/sqlite-chat-thread-read-repository';

export const createSqliteChatRepositories = (database: SqliteDatabase): ChatRepositories => {
  const executor = new QueuedExecutor(database);
  return {
    connections: new SqliteChatConnectionRepository(executor),
    conversations: new SqliteChatConversationRepository(executor),
    messages: new SqliteChatMessageRepository(executor),
    members: new SqliteChatMemberRepository(executor),
    emoji: new SqliteChatEmojiRepository(executor),
    syncStates: new SqliteChatSyncStateRepository(executor),
    threadReads: new SqliteChatThreadReadRepository(executor),
  };
};
