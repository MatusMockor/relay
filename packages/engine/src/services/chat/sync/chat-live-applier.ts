import {
  type ChatConnectionId,
  type ChatConversation,
  chatConversationId,
  type ChatExternalId,
  chatMessageId,
  isChatConversationShown,
} from '@relay/shared/domain';
import type { ChatConnectionRecord, ChatLiveEvent } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest } from '../shared/chat-ingest';
import type { ChatMemberDirectory } from '../shared/chat-member-directory';
import { withReaction } from '../shared/chat-reactions';
import type { ChatDirectorySync } from './chat-directory-sync';

export type ChatContentEvent = Exclude<
  ChatLiveEvent,
  { type: 'conversationsChanged' } | { type: 'resync' }
>;

export class ChatLiveApplier {
  private readonly strangers = new Map<ChatConnectionId, Set<ChatExternalId>>();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events'>,
    private readonly gateway: ChatGateway,
    private readonly ingest: ChatIngest,
    private readonly members: ChatMemberDirectory,
    private readonly directory: ChatDirectorySync,
  ) {}

  forgetStrangers(id: ChatConnectionId): void {
    this.strangers.delete(id);
  }

  async apply(id: ChatConnectionId, event: ChatContentEvent): Promise<void> {
    switch (event.type) {
      case 'message':
        return this.applyMessage(id, event);
      case 'messageRemoved':
        return this.applyRemoval(id, event);
      case 'reaction':
        return this.applyReaction(id, event);
      case 'membersChanged':
        return this.applyMembers(id, event.memberId);
      case 'emojiChanged':
        return this.directory.syncEmoji(id);
    }
  }

  private async applyMessage(
    id: ChatConnectionId,
    { message, change }: Extract<ChatContentEvent, { type: 'message' }>,
  ): Promise<void> {
    const connection = await this.gateway.connection(id);
    const conversation = await this.conversationOf(connection, message.externalId);
    if (conversation === null || !isChatConversationShown(connection, conversation)) {
      return;
    }
    await this.ingest.apply({
      connection,
      conversationId: conversation.id,
      messages: [message],
      source: 'live',
      announce: true,
      isRewrite: change === 'updated',
    });
  }

  private applyRemoval(
    id: ChatConnectionId,
    { externalId, ts, threadTs }: Extract<ChatContentEvent, { type: 'messageRemoved' }>,
  ): Promise<void> {
    const messageId = chatMessageId(chatConversationId(id, externalId), ts);
    return this.ingest.remove(messageId, { ts, threadTs, alsoInChannel: true, replyCount: 0 });
  }

  private async applyReaction(
    id: ChatConnectionId,
    event: Extract<ChatContentEvent, { type: 'reaction' }>,
  ): Promise<void> {
    const { selfMemberId } = await this.gateway.connection(id);
    const messageId = chatMessageId(chatConversationId(id, event.externalId), event.ts);
    await this.ingest.modify(messageId, (message) => ({
      ...message,
      reactions: withReaction(message.reactions, { ...event, selfMemberId }),
    }));
  }

  private async applyMembers(id: ChatConnectionId, memberId: ChatExternalId | null): Promise<void> {
    if (memberId === null) {
      return this.directory.syncMembers(id);
    }
    await this.members.refresh(await this.gateway.connection(id), memberId);
    await this.deps.events.publish({ type: 'connection.changed', connectionId: id });
  }

  private async conversationOf(
    connection: ChatConnectionRecord,
    externalId: ChatExternalId,
  ): Promise<ChatConversation | null> {
    const id = chatConversationId(connection.id, externalId);
    const stored = await this.deps.repositories.conversations.findById(id);
    if (stored !== null || this.strangers.get(connection.id)?.has(externalId) === true) {
      return stored;
    }
    const remote = await this.gateway.fetch(connection.id, (provider, access) =>
      provider.conversation(access, externalId),
    );
    if (remote === null || remote.kind === 'channel') {
      this.rememberStranger(connection.id, externalId);
      return null;
    }
    const created = await this.deps.repositories.conversations.upsert(
      await this.directory.entryOf(connection, remote),
    );
    await this.deps.events.publish({ type: 'conversation.changed', conversationId: created.id });
    return created;
  }

  private rememberStranger(id: ChatConnectionId, externalId: ChatExternalId): void {
    this.strangers.set(id, new Set([...(this.strangers.get(id) ?? []), externalId]));
  }
}
