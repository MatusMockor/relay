import type { ChatConnectionId, ChatCredentials } from '@relay/shared/domain';

export interface ChatSecretStore {
  get(connectionId: ChatConnectionId): Promise<ChatCredentials | null>;
  set(connectionId: ChatConnectionId, credentials: ChatCredentials): Promise<void>;
  delete(connectionId: ChatConnectionId): Promise<void>;
}
