import type { ChatConnectionId, ChatCredentials, ChatEvent } from '@relay/shared/domain';
import type { ChatEventPublisher, ChatSecretStore } from '../../../src';

export class MemoryChatSecrets implements ChatSecretStore {
  readonly stored = new Map<ChatConnectionId, ChatCredentials>();
  failSet: Error | null = null;
  beforeSet: () => Promise<void> = () => Promise.resolve();
  beforeDelete: () => Promise<void> = () => Promise.resolve();

  get(connectionId: ChatConnectionId): Promise<ChatCredentials | null> {
    return Promise.resolve(this.stored.get(connectionId) ?? null);
  }

  async set(connectionId: ChatConnectionId, credentials: ChatCredentials): Promise<void> {
    await this.beforeSet();
    if (this.failSet !== null) {
      return Promise.reject(this.failSet);
    }
    this.stored.set(connectionId, credentials);
  }

  async delete(connectionId: ChatConnectionId): Promise<void> {
    await this.beforeDelete();
    this.stored.delete(connectionId);
  }
}

export class RecordingChatEvents implements ChatEventPublisher {
  readonly published: ChatEvent[] = [];
  failure: Error | null = null;

  publish(event: ChatEvent): Promise<void> {
    if (this.failure !== null) {
      return Promise.reject(this.failure);
    }
    this.published.push(event);
    return Promise.resolve();
  }

  clear(): void {
    this.published.length = 0;
  }
}
