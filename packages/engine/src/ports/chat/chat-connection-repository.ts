import type { ChatConnectionId, ChatConnectionStatus } from '@relay/shared/domain';
import type { ChatConnectionRecord } from '../../model/chat';

export interface ChatConnectionStatusChange {
  readonly status: ChatConnectionStatus;
  readonly lastError: string | null;
  readonly updatedAt: string;
}

export interface ChatConnectionPreferences {
  readonly agentAccess?: boolean | undefined;
  readonly showAll?: boolean | undefined;
  readonly updatedAt: string;
}

export interface ChatConnectionRepository {
  list(): Promise<ChatConnectionRecord[]>;
  findById(id: ChatConnectionId): Promise<ChatConnectionRecord | null>;
  save(record: ChatConnectionRecord): Promise<ChatConnectionRecord>;
  recordStatus(
    id: ChatConnectionId,
    change: ChatConnectionStatusChange,
  ): Promise<ChatConnectionRecord | null>;
  updatePreferences(
    id: ChatConnectionId,
    preferences: ChatConnectionPreferences,
  ): Promise<ChatConnectionRecord | null>;
  deleteWithData(id: ChatConnectionId): Promise<boolean>;
}
