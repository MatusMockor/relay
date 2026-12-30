import type {
  ChatMessage,
  ChatMessageRefInput,
  EditChatMessageInput,
  ReactToChatMessageInput,
} from '@relay/shared/domain';
import { NotFoundError } from '../../../errors';
import type { ChatMessageRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest, ChatMessageChange } from '../shared/chat-ingest';
import type { ChatLookup, ChatMessageContext } from '../shared/chat-lookup';
import type { ChatMemberDirectory } from '../shared/chat-member-directory';
import {
  memberIdsToResolve,
  toChatMessage,
  toChatMessageRecord,
} from '../shared/chat-message-mapper';
import { withReaction } from '../shared/chat-reactions';

export interface ChatMessageEditorParts {
  readonly gateway: ChatGateway;
  readonly lookup: ChatLookup;
  readonly ingest: ChatIngest;
  readonly members: ChatMemberDirectory;
}

export class ChatMessageEditor {
  constructor(
    private readonly deps: Pick<ChatDeps, 'clock'>,
    private readonly parts: ChatMessageEditorParts,
  ) {}

  async edit({ messageId, text }: EditChatMessageInput): Promise<ChatMessage> {
    const context = await this.parts.lookup.ownMessage(messageId);
    const { connection, externalId, ts } = context;
    const { threadTs } = context.message;
    const remote = await this.parts.gateway.call(connection.id, (provider, access) =>
      provider.edit(access, { externalId, ts, threadTs, text }),
    );
    const members = await this.parts.members.resolve(connection, memberIdsToResolve(remote));
    const edited = toChatMessageRecord(connection, remote, members);
    return this.change(context, (message) => ({
      ...message,
      text: edited.text,
      blocks: edited.blocks,
      mentionsSelf: edited.mentionsSelf,
      editedAt: edited.editedAt ?? this.deps.clock.now().toISOString(),
    }));
  }

  async remove({ messageId }: ChatMessageRefInput): Promise<void> {
    const context = await this.parts.lookup.ownMessage(messageId);
    const { connection, externalId, ts } = context;
    const { threadTs } = context.message;
    try {
      await this.parts.gateway.call(connection.id, (provider, access) =>
        provider.remove(access, { externalId, ts, threadTs }),
      );
    } catch (error) {
      if (!(error instanceof NotFoundError) || (await this.parts.lookup.isListed(context))) {
        throw error;
      }
    }
    await this.parts.ingest.remove(messageId, context.message);
  }

  async react({ messageId, name, active }: ReactToChatMessageInput): Promise<ChatMessage> {
    const context = await this.parts.lookup.writableMessage(messageId);
    const { connection, externalId, ts } = context;
    await this.parts.gateway.call(connection.id, (provider, access) =>
      provider.react(access, { externalId, ts, name, active }),
    );
    const { selfMemberId } = connection;
    return this.change(context, (message) => ({
      ...message,
      reactions: withReaction(message.reactions, {
        name,
        active,
        memberId: selfMemberId,
        selfMemberId,
      }),
    }));
  }

  private async change(
    { message }: ChatMessageContext,
    change: ChatMessageChange,
  ): Promise<ChatMessage> {
    const stored: ChatMessageRecord | null = await this.parts.ingest.modify(
      message.id,
      change,
      message,
    );
    return toChatMessage(stored ?? change(message));
  }
}
