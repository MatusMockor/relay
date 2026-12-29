import type { ChatConnectionService } from '@relay/engine';
import type { ChatConnectionId, ChatConnectionIdInput } from '@relay/shared/domain';

export interface ConnectionHistory {
  forget(connectionId: ChatConnectionId): Promise<void>;
}

export class ForgettingChatConnections implements ChatConnectionService {
  constructor(
    private readonly connections: ChatConnectionService,
    private readonly history: ConnectionHistory,
  ) {}

  list: ChatConnectionService['list'] = () => this.connections.list();

  connect: ChatConnectionService['connect'] = (input) => this.connections.connect(input);

  update: ChatConnectionService['update'] = (input) => this.connections.update(input);

  async disconnect(input: ChatConnectionIdInput): Promise<void> {
    await this.connections.disconnect(input);
    await this.history.forget(input.id);
  }
}
