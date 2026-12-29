import {
  type ChatConnectionId,
  type ChatConversation,
  type ChatConversationId,
  isChatConversationShown,
} from '@relay/shared/domain';
import type { ChatDeps, ChatLiveListener, ChatLiveSession } from '../../../ports/chat';
import type { ChatFileCache } from '../files/chat-file-cache';
import type { ChatReadMarker } from '../messages/chat-read-marker';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatConversationSync, ChatSyncDepth } from './chat-conversation-sync';
import type { ChatDirectorySync } from './chat-directory-sync';
import type { ChatContentEvent, ChatLiveApplier } from './chat-live-applier';
import type { ChatRetention } from './chat-retention';

export interface ChatSync {
  runnableConnections(): Promise<ChatConnectionId[]>;
  trackedConversations(connectionId: ChatConnectionId): Promise<ChatConversation[]>;
  syncMembers(connectionId: ChatConnectionId): Promise<void>;
  syncConversations(connectionId: ChatConnectionId): Promise<void>;
  syncEmoji(connectionId: ChatConnectionId): Promise<void>;
  syncConversation(
    id: ChatConversationId,
    depth: ChatSyncDepth,
    signal?: AbortSignal,
  ): Promise<number>;
  syncReadState(id: ChatConversationId): Promise<void>;
  openLive(connectionId: ChatConnectionId, listener: ChatLiveListener): Promise<ChatLiveSession>;
  applyLive(connectionId: ChatConnectionId, event: ChatContentEvent): Promise<void>;
  pruneExpired(): Promise<number>;
  release(): Promise<void>;
}

export interface ChatSyncParts {
  readonly gateway: ChatGateway;
  readonly conversations: ChatConversationSync;
  readonly directory: ChatDirectorySync;
  readonly live: ChatLiveApplier;
  readonly retention: ChatRetention;
  readonly reads: ChatReadMarker;
  readonly files: ChatFileCache;
}

export class ChatSyncService implements ChatSync {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories'>,
    private readonly parts: ChatSyncParts,
  ) {}

  async runnableConnections(): Promise<ChatConnectionId[]> {
    const connections = await this.deps.repositories.connections.list();
    return connections.filter(({ status }) => status !== 'error').map(({ id }) => id);
  }

  async trackedConversations(connectionId: ChatConnectionId): Promise<ChatConversation[]> {
    const connection = await this.deps.repositories.connections.findById(connectionId);
    if (connection === null) {
      return [];
    }
    const listed = await this.deps.repositories.conversations.listByConnection(connectionId);
    return listed.filter(
      (conversation) => !conversation.archived && isChatConversationShown(connection, conversation),
    );
  }

  syncMembers(connectionId: ChatConnectionId): Promise<void> {
    return this.parts.directory.syncMembers(connectionId);
  }

  async syncConversations(connectionId: ChatConnectionId): Promise<void> {
    await this.parts.directory.syncConversations(connectionId);
    this.parts.live.forgetStrangers(connectionId);
  }

  syncEmoji(connectionId: ChatConnectionId): Promise<void> {
    return this.parts.directory.syncEmoji(connectionId);
  }

  async syncConversation(
    id: ChatConversationId,
    depth: ChatSyncDepth,
    signal?: AbortSignal,
  ): Promise<number> {
    const conversation = await this.deps.repositories.conversations.findById(id);
    if (conversation === null) {
      return 0;
    }
    return this.parts.conversations.sync(conversation, depth, signal);
  }

  async syncReadState(id: ChatConversationId): Promise<void> {
    const conversation = await this.deps.repositories.conversations.findById(id);
    if (conversation === null) {
      return;
    }
    await this.parts.conversations.syncReadState(conversation);
  }

  openLive(connectionId: ChatConnectionId, listener: ChatLiveListener): Promise<ChatLiveSession> {
    return this.parts.gateway.openLive(connectionId, listener);
  }

  applyLive(connectionId: ChatConnectionId, event: ChatContentEvent): Promise<void> {
    return this.parts.live.apply(connectionId, event);
  }

  pruneExpired(): Promise<number> {
    return this.parts.retention.prune();
  }

  async release(): Promise<void> {
    this.parts.files.clear();
    await this.parts.reads.flush();
  }
}
