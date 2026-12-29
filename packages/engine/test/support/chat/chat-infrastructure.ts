import type { ChatConnectionId, ChatCredentials, ChatEvent } from '@relay/shared/domain';
import type { ChatEventPublisher, ChatSecretStore } from '../../../src';

export class MemoryChatSecrets implements ChatSecretStore {
  readonly stored = new Map<ChatConnectionId, ChatCredentials>();
  failSet: Error | null = null;

  get(connectionId: ChatConnectionId): Promise<ChatCredentials | null> {
    return Promise.resolve(this.stored.get(connectionId) ?? null);
  }

  set(connectionId: ChatConnectionId, credentials: ChatCredentials): Promise<void> {
    if (this.failSet !== null) {
      return Promise.reject(this.failSet);
    }
    this.stored.set(connectionId, credentials);
    return Promise.resolve();
  }

  delete(connectionId: ChatConnectionId): Promise<void> {
    this.stored.delete(connectionId);
    return Promise.resolve();
  }
}

export class RecordingChatEvents implements ChatEventPublisher {
  readonly published: ChatEvent[] = [];

  publish(event: ChatEvent): Promise<void> {
    this.published.push(event);
    return Promise.resolve();
  }

  clear(): void {
    this.published.length = 0;
  }
}
