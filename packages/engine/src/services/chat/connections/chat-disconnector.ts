import type { ChatConnectionId } from '@relay/shared/domain';
import type { ChatDeps } from '../../../ports/chat';
import type { KeyedSerializer } from '../../shared/keyed-serializer';
import type { ChatFileCache } from '../files/chat-file-cache';
import type { ChatReadMarker } from '../messages/chat-read-marker';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatReachability } from '../shared/chat-reachability';
import type { ChatSessionControl } from '../shared/chat-session-control';

export interface ChatDisconnectorParts {
  readonly gateway: ChatGateway;
  readonly sessions: ChatSessionControl;
  readonly serializer: KeyedSerializer;
  readonly reads: ChatReadMarker;
  readonly files: ChatFileCache;
  readonly reachability: ChatReachability;
}

export class ChatDisconnector {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'providers' | 'secrets' | 'events'>,
    private readonly parts: ChatDisconnectorParts,
  ) {}

  disconnect(id: ChatConnectionId): Promise<void> {
    return this.parts.serializer.run(id, async () => {
      const { provider, createdAt } = await this.parts.gateway.connection(id);
      await this.parts.sessions.stop(id);
      this.parts.reads.drop(id);
      this.parts.reachability.forget(id);
      this.parts.files.dropConnection(id);
      await this.erase(id);
      this.deps.providers.get(provider)?.release({ connectionId: id, connectedAt: createdAt });
      await this.deps.events.publish({ type: 'connection.changed', connectionId: id });
      await this.deps.events.publish({ type: 'reset' });
    });
  }

  private async erase(id: ChatConnectionId): Promise<void> {
    try {
      await this.deps.secrets.delete(id);
      await this.deps.repositories.connections.deleteWithData(id);
    } catch (error) {
      this.parts.sessions.restart(id);
      throw error;
    }
  }
}
