import { ForbiddenError, type ChatConnectionService, type ChatServices } from '@relay/engine';
import {
  isChatConversationShown,
  type ChatConnection,
  type ChatConnectionId,
  type ChatConversation,
  type ChatConversationId,
} from '@relay/shared/domain';

export type ChatToolEnabled = () => Promise<boolean>;

export interface ChatDirectoryServices {
  readonly connections: Pick<ChatConnectionService, 'list'>;
  readonly conversations: Pick<ChatServices['conversations'], 'list'>;
}

export interface ReadableChat {
  readonly connections: ReadonlyMap<ChatConnectionId, ChatConnection>;
  readonly conversations: ReadonlyMap<ChatConversationId, ChatConversation>;
}

const byId = <Item extends { readonly id: string }>(
  items: readonly Item[],
): Map<Item['id'], Item> => new Map(items.map((item) => [item.id, item]));

export class ChatToolAccess {
  constructor(
    private readonly services: ChatDirectoryServices,
    private readonly enabled: ChatToolEnabled,
  ) {}

  async readable(): Promise<ReadableChat> {
    if (!(await this.enabled())) {
      throw new ForbiddenError('Chat tools are turned off in Relay');
    }
    return this.allowed();
  }

  async hasReadable(): Promise<boolean> {
    return (await this.enabled()) && (await this.allowed()).conversations.size > 0;
  }

  private async allowed(): Promise<ReadableChat> {
    const connections = byId(
      (await this.services.connections.list()).filter((connection) => connection.agentAccess),
    );
    if (connections.size === 0) {
      return { connections, conversations: new Map() };
    }
    const conversations = (await this.services.conversations.list()).filter((conversation) => {
      const connection = connections.get(conversation.connectionId);
      return connection !== undefined && isChatConversationShown(connection, conversation);
    });
    return { connections, conversations: byId(conversations) };
  }
}
