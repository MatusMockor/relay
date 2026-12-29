import type { ChatSecretStore } from '@relay/engine';
import { parseJsonOrNull, type SecretStore } from '@relay/local-runtime';
import {
  type ChatConnectionId,
  type ChatCredentials,
  ChatCredentialsSchema,
} from '@relay/shared/domain';

export class SecretStoreChatSecrets implements ChatSecretStore {
  constructor(private readonly store: SecretStore) {}

  async get(connectionId: ChatConnectionId): Promise<ChatCredentials | null> {
    const raw = await this.store.get(connectionId);
    if (raw === null) {
      return null;
    }
    const parsed = ChatCredentialsSchema.safeParse(parseJsonOrNull(raw));
    return parsed.success ? parsed.data : null;
  }

  set(connectionId: ChatConnectionId, credentials: ChatCredentials): Promise<void> {
    return this.store.set(connectionId, JSON.stringify(ChatCredentialsSchema.parse(credentials)));
  }

  delete(connectionId: ChatConnectionId): Promise<void> {
    return this.store.delete(connectionId);
  }
}
