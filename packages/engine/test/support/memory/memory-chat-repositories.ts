import type {
  ChatConnectionId,
  ChatConversationId,
  ChatCustomEmoji,
  ChatExternalId,
  ChatMember,
} from '@relay/shared/domain';
import { parseChatConversationId } from '@relay/shared/domain';
import type {
  ChatEmojiRepository,
  ChatMemberRepository,
  ChatRepositories,
  ChatSyncState,
  ChatSyncStateRepository,
} from '../../../src';
import { MemoryChatConnectionRepository } from './memory-chat-connection-repository';
import { MemoryChatConversationRepository } from './memory-chat-conversation-repository';
import { MemoryChatMessageRepository } from './memory-chat-message-repository';
import { MemoryChatTables } from './memory-chat-tables';
import { MemoryChatThreadReadRepository } from './memory-chat-thread-read-repository';

export class MemoryChatMemberRepository implements ChatMemberRepository {
  constructor(private readonly tables: MemoryChatTables) {}

  listByConnection(connectionId: ChatConnectionId): Promise<ChatMember[]> {
    return Promise.resolve(
      [...this.tables.members.values()].filter((member) => member.connectionId === connectionId),
    );
  }

  findById(connectionId: ChatConnectionId, memberId: ChatExternalId): Promise<ChatMember | null> {
    return Promise.resolve(this.tables.members.get(`${connectionId}:${memberId}`) ?? null);
  }

  upsertAll(members: readonly ChatMember[]): Promise<void> {
    members.forEach((member) => {
      this.tables.members.set(`${member.connectionId}:${member.id}`, member);
    });
    return Promise.resolve();
  }
}

export class MemoryChatEmojiRepository implements ChatEmojiRepository {
  constructor(private readonly tables: MemoryChatTables) {}

  listByConnection(connectionId: ChatConnectionId): Promise<ChatCustomEmoji[]> {
    return Promise.resolve([...(this.tables.emoji.get(connectionId) ?? [])]);
  }

  replaceAll(connectionId: ChatConnectionId, emoji: readonly ChatCustomEmoji[]): Promise<void> {
    this.tables.emoji.set(connectionId, emoji);
    return Promise.resolve();
  }
}

export class MemoryChatSyncStateRepository implements ChatSyncStateRepository {
  constructor(private readonly tables: MemoryChatTables) {}

  find(conversationId: ChatConversationId): Promise<ChatSyncState | null> {
    return Promise.resolve(this.tables.syncStates.get(conversationId) ?? null);
  }

  listByConnection(connectionId: ChatConnectionId): Promise<ChatSyncState[]> {
    return Promise.resolve(
      [...this.tables.syncStates.values()].filter(
        ({ conversationId }) =>
          parseChatConversationId(conversationId).connectionId === connectionId,
      ),
    );
  }

  save(state: ChatSyncState): Promise<void> {
    this.tables.syncStates.set(state.conversationId, state);
    return Promise.resolve();
  }

  delete(conversationId: ChatConversationId): Promise<void> {
    this.tables.syncStates.delete(conversationId);
    return Promise.resolve();
  }
}

export interface MemoryChatRepositories extends ChatRepositories {
  readonly tables: MemoryChatTables;
  readonly messages: MemoryChatMessageRepository;
}

export const createMemoryChatRepositories = (
  tables = new MemoryChatTables(),
): MemoryChatRepositories => ({
  tables,
  connections: new MemoryChatConnectionRepository(tables),
  conversations: new MemoryChatConversationRepository(tables),
  messages: new MemoryChatMessageRepository(tables),
  members: new MemoryChatMemberRepository(tables),
  emoji: new MemoryChatEmojiRepository(tables),
  syncStates: new MemoryChatSyncStateRepository(tables),
  threadReads: new MemoryChatThreadReadRepository(tables),
});
