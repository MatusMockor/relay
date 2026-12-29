import type { ChatConnection, ChatConnectionStatus, ConnectChatInput } from '@relay/shared/domain';
import type { ChatAccount, ChatConnectionRecord } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { KeyedSerializer } from '../../shared/keyed-serializer';
import { toChatError } from '../shared/chat-failures';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatSessionControl } from '../shared/chat-session-control';
import { toChatConnection } from './chat-connection-view';

export interface ChatConnectorParts {
  readonly gateway: ChatGateway;
  readonly sessions: ChatSessionControl;
  readonly serializer: KeyedSerializer;
}

export class ChatConnector {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'secrets' | 'events' | 'clock'>,
    private readonly parts: ChatConnectorParts,
  ) {}

  async connect(input: ConnectChatInput): Promise<ChatConnection> {
    const account = await this.parts.gateway
      .provider(input.provider)
      .verify(input)
      .catch((error: unknown) => {
        throw toChatError(error);
      });
    return this.parts.serializer.run(account.connectionId, () => this.store(input, account));
  }

  private async store(input: ConnectChatInput, account: ChatAccount): Promise<ChatConnection> {
    const { connections } = this.deps.repositories;
    const existing = await connections.findById(account.connectionId);
    if (existing === null) {
      await connections.save(this.recordOf(input, account, null, 'connecting'));
    }
    await this.storeSecret(input, account, existing === null);
    const saved = await connections.save(this.recordOf(input, account, existing, 'ok'));
    await this.deps.events.publish({ type: 'connection.changed', connectionId: saved.id });
    this.parts.sessions.restart(saved.id);
    return toChatConnection(saved);
  }

  private async storeSecret(
    input: ConnectChatInput,
    { connectionId }: ChatAccount,
    created: boolean,
  ): Promise<void> {
    try {
      await this.deps.secrets.set(connectionId, input);
    } catch (error) {
      if (created) {
        await this.deps.repositories.connections.deleteWithData(connectionId);
      }
      throw error;
    }
  }

  private recordOf(
    input: ConnectChatInput,
    account: ChatAccount,
    existing: ChatConnectionRecord | null,
    status: ChatConnectionStatus,
  ): ChatConnectionRecord {
    const { connectionId, ...details } = account;
    const now = this.deps.clock.now().toISOString();
    return {
      ...details,
      id: connectionId,
      provider: input.provider,
      workspaceName: account.workspaceName.slice(0, 255),
      selfName: account.selfName.slice(0, 255),
      status,
      lastError: null,
      agentAccess: existing?.agentAccess ?? false,
      showAll: existing?.showAll ?? true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
  }
}
