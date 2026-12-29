import {
  type ChatConversation,
  type ChatConversationId,
  type ChatExternalId,
  type ChatMessageId,
  type ChatTs,
  parseChatConversationId,
  parseChatMessageId,
} from '@relay/shared/domain';
import { ForbiddenError, NotFoundError } from '../../../errors';
import type {
  ChatConnectionRecord,
  ChatMessageRecord,
  RemoteChatMessage,
  RemoteChatMessagePage,
} from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import { CHAT_NOT_OWN_MESSAGE, CHAT_READ_ONLY_MESSAGE } from './chat-failures';
import type { ChatGateway } from './chat-gateway';
import type { ChatMemberDirectory } from './chat-member-directory';
import { memberIdsToResolve, toChatMessageRecord } from './chat-message-mapper';
import { isThreadReply } from './chat-threading';
import { followingChatTs, precedingChatTs } from './chat-ts';

const REPLIES_CHECK_SIZE = 10;

export interface ChatConversationContext {
  readonly connection: ChatConnectionRecord;
  readonly conversation: ChatConversation;
  readonly externalId: ChatExternalId;
}

export interface ChatMessageContext extends ChatConversationContext {
  readonly message: ChatMessageRecord;
  readonly ts: ChatTs;
}

const assertWritable = (connection: ChatConnectionRecord): void => {
  if (!connection.canWrite) {
    throw new ForbiddenError(CHAT_READ_ONLY_MESSAGE);
  }
};

export class ChatLookup {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories'>,
    private readonly gateway: ChatGateway,
    private readonly members: ChatMemberDirectory,
  ) {}

  async conversation(id: ChatConversationId): Promise<ChatConversationContext> {
    const conversation = await this.deps.repositories.conversations.findById(id);
    if (conversation === null) {
      throw new NotFoundError('Chat conversation', id);
    }
    const { connectionId, externalId } = parseChatConversationId(id);
    return { connection: await this.gateway.connection(connectionId), conversation, externalId };
  }

  async writableConversation(id: ChatConversationId): Promise<ChatConversationContext> {
    const context = await this.conversation(id);
    assertWritable(context.connection);
    return context;
  }

  async message(id: ChatMessageId): Promise<ChatMessageContext> {
    const { conversationId, ts } = parseChatMessageId(id);
    const context = await this.conversation(conversationId);
    const stored = await this.deps.repositories.messages.findById(id);
    const message = stored ?? (await this.remoteMessage(context, ts));
    if (message === null) {
      throw new NotFoundError('Chat message', id);
    }
    return { ...context, message, ts };
  }

  async writableMessage(id: ChatMessageId): Promise<ChatMessageContext> {
    const context = await this.message(id);
    assertWritable(context.connection);
    return context;
  }

  async ownMessage(id: ChatMessageId): Promise<ChatMessageContext> {
    const context = await this.writableMessage(id);
    if (!context.message.isOwn || context.message.isSystem) {
      throw new ForbiddenError(CHAT_NOT_OWN_MESSAGE);
    }
    return context;
  }

  async isListed({ connection, externalId, message }: ChatMessageContext): Promise<boolean> {
    const { ts, threadTs } = message;
    if (threadTs === null || !isThreadReply(message)) {
      const listed = await this.fetchPage(connection, externalId, ts);
      return listed.incomplete || listed.messages.some((listing) => listing.ts === ts);
    }
    const page = await this.gateway.call(connection.id, (provider, access) =>
      provider.replies(access, {
        externalId,
        threadTs,
        oldest: precedingChatTs(ts),
        cursor: null,
        limit: REPLIES_CHECK_SIZE,
      }),
    );
    return page.incomplete || page.messages.some((reply) => reply.ts === ts);
  }

  private async remoteMessage(
    { connection, externalId }: ChatConversationContext,
    ts: ChatTs,
  ): Promise<ChatMessageRecord | null> {
    const remote = await this.fetch(connection, externalId, ts);
    if (remote === null) {
      return null;
    }
    const members = await this.members.resolve(connection, memberIdsToResolve(remote));
    return toChatMessageRecord(connection, remote, members);
  }

  private async fetch(
    connection: ChatConnectionRecord,
    externalId: ChatExternalId,
    ts: ChatTs,
  ): Promise<RemoteChatMessage | null> {
    const page = await this.fetchPage(connection, externalId, ts);
    return page.messages.find((message) => message.ts === ts) ?? null;
  }

  private fetchPage(
    { id }: ChatConnectionRecord,
    externalId: ChatExternalId,
    ts: ChatTs,
  ): Promise<RemoteChatMessagePage> {
    return this.gateway.call(id, (provider, access) =>
      provider.history(access, {
        externalId,
        oldest: null,
        latest: followingChatTs(ts),
        cursor: null,
        limit: 1,
      }),
    );
  }
}
