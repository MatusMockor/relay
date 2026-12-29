import { ProviderError } from '@relay/engine';
import {
  chatConversationId,
  ChatConnectionSchema,
  ChatConversationSchema,
  chatMessageId,
  ChatMessageSchema,
  compareChatTs,
  type ChatConnection,
  type ChatConnectionId,
  type ChatConversation,
  type ChatConversationId,
  type ChatMessage,
  type ChatSearchHit,
  type SearchChatInput,
} from '@relay/shared/domain';
import type { ChatToolServices } from '../../src/chat/engine-chat-tools';

export const sentAtOf = (ts: string): string => new Date(Number(ts) * 1_000).toISOString();

export class InMemoryChat implements ChatToolServices {
  enabled = true;
  incomplete = false;
  readonly searches: SearchChatInput[] = [];
  readonly failing = new Set<ChatConnectionId>();
  private readonly connectionList: ChatConnection[] = [];
  private readonly conversationList: ChatConversation[] = [];
  private readonly messageList: ChatMessage[] = [];

  readonly connections = { list: () => Promise.resolve([...this.connectionList]) };
  readonly conversations = { list: () => Promise.resolve([...this.conversationList]) };
  readonly messages: ChatToolServices['messages'] = {
    list: ({ conversationId, before, limit }) => {
      const older = this.messageList
        .filter((message) => message.conversationId === conversationId)
        .filter((message) => before === null || compareChatTs(message.ts, before) < 0)
        .sort((left, right) => compareChatTs(left.ts, right.ts));
      const messages = older.slice(-limit);
      return Promise.resolve({
        messages,
        nextBefore: older.length > limit ? (messages[0]?.ts ?? null) : null,
      });
    },
    thread: ({ conversationId, threadTs }) =>
      Promise.resolve(
        this.messageList.filter(
          (message) =>
            message.conversationId === conversationId &&
            (message.ts === threadTs || message.threadTs === threadTs),
        ),
      ),
    search: (input) => {
      this.searches.push(input);
      if (input.connectionId !== null && this.failing.has(input.connectionId)) {
        return Promise.reject(new ProviderError('Workspace is unavailable'));
      }
      return Promise.resolve({
        hits: this.messageList
          .filter((message) => message.text.includes(input.query))
          .map(this.hitOf),
        incomplete: this.incomplete,
      });
    },
  };

  addConnection(id: string, overrides: Partial<ChatConnection> = {}): ChatConnection {
    const connection = ChatConnectionSchema.parse({
      id,
      provider: 'slack',
      workspaceName: `Workspace ${id}`,
      workspaceUrl: 'https://acme.slack.test',
      workspaceIconUrl: null,
      selfMemberId: 'U1',
      selfName: 'Jana',
      status: 'ok',
      lastError: null,
      canWrite: true,
      agentAccess: true,
      showAll: true,
      ...overrides,
    });
    this.connectionList.push(connection);
    return connection;
  }

  setAgentAccess(id: string, agentAccess: boolean): void {
    const index = this.connectionList.findIndex((connection) => connection.id === id);
    this.connectionList.splice(
      index,
      1,
      ...this.connectionList.slice(index, index + 1).map((found) => ({ ...found, agentAccess })),
    );
  }

  addConversation(
    connection: ChatConnection,
    externalId: string,
    overrides: Partial<ChatConversation> = {},
  ): ChatConversation {
    const conversation = ChatConversationSchema.parse({
      id: chatConversationId(connection.id, externalId),
      connectionId: connection.id,
      kind: 'channel',
      name: externalId.toLowerCase(),
      topic: null,
      memberId: null,
      muted: false,
      archived: false,
      visible: true,
      lastReadTs: null,
      latest: null,
      unreadCount: 0,
      mentionCount: 0,
      ...overrides,
    });
    this.conversationList.push(conversation);
    return conversation;
  }

  addMessage(
    conversationId: ChatConversationId,
    ts: string,
    overrides: Partial<ChatMessage> = {},
  ): ChatMessage {
    const message = ChatMessageSchema.parse({
      id: chatMessageId(conversationId, ts),
      conversationId,
      ts,
      threadTs: null,
      authorId: 'U2',
      authorName: 'Peter',
      authorAvatarUrl: null,
      sentAt: sentAtOf(ts),
      editedAt: null,
      text: `Správa ${ts}`,
      blocks: [],
      reactions: [],
      files: [],
      replyCount: 0,
      latestReplyAt: null,
      isOwn: false,
      isSystem: false,
      alsoInChannel: false,
      ...overrides,
    });
    this.messageList.push(message);
    return message;
  }

  private readonly hitOf = (message: ChatMessage): ChatSearchHit => {
    const conversation = this.conversationList.find((item) => item.id === message.conversationId);
    return {
      messageId: message.id,
      conversationId: message.conversationId,
      connectionId: conversation?.connectionId ?? ('unknown' as ChatConnectionId),
      conversationName: conversation?.name ?? '',
      ts: message.ts,
      threadTs: message.threadTs,
      authorName: message.authorName,
      sentAt: message.sentAt,
      text: message.text,
      permalink: null,
    };
  };
}
