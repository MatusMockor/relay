import type {
  ChatConnection,
  ChatConnectionIdInput,
  ConnectChatInput,
  UpdateChatConnectionInput,
} from '@relay/shared/domain';
import { NotFoundError } from '../../../errors';
import type { ChatConnectionRecord } from '../../../model/chat';
import type { ChatConnectionService, ChatDeps } from '../../../ports/chat';
import type { ChatReachability } from '../shared/chat-reachability';
import type { ChatSessionControl } from '../shared/chat-session-control';
import { reachableView, toChatConnection } from './chat-connection-view';
import type { ChatConnector } from './chat-connector';
import type { ChatDisconnector } from './chat-disconnector';

export interface ChatConnectionsParts {
  readonly connector: ChatConnector;
  readonly disconnector: ChatDisconnector;
  readonly sessions: ChatSessionControl;
  readonly reachability: ChatReachability;
}

export class ChatConnections implements ChatConnectionService {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events' | 'clock'>,
    private readonly parts: ChatConnectionsParts,
  ) {}

  async list(): Promise<ChatConnection[]> {
    const records = await this.deps.repositories.connections.list();
    return records.map((record) => this.view(record));
  }

  connect(input: ConnectChatInput): Promise<ChatConnection> {
    return this.parts.connector.connect(input);
  }

  disconnect({ id }: ChatConnectionIdInput): Promise<void> {
    return this.parts.disconnector.disconnect(id);
  }

  async update({ id, agentAccess, showAll }: UpdateChatConnectionInput): Promise<ChatConnection> {
    const updated = await this.deps.repositories.connections.updatePreferences(id, {
      agentAccess,
      showAll,
      updatedAt: this.deps.clock.now().toISOString(),
    });
    if (updated === null) {
      throw new NotFoundError('Chat connection', id);
    }
    await this.deps.events.publish({ type: 'connection.changed', connectionId: id });
    this.parts.sessions.refresh(id);
    return this.view(updated);
  }

  private view(record: ChatConnectionRecord): ChatConnection {
    const { reachability } = this.parts;
    return reachableView(toChatConnection(record), {
      lost: reachability.isLost(record.id),
      liveLost: reachability.isLiveLost(record.id),
      liveSilent: reachability.silence.has(record.id),
    });
  }
}
