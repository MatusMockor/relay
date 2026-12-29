import type { ChatConnectionId, ChatExternalId, ChatMember } from '@relay/shared/domain';

export interface ChatMemberRepository {
  listByConnection(connectionId: ChatConnectionId): Promise<ChatMember[]>;
  findById(connectionId: ChatConnectionId, memberId: ChatExternalId): Promise<ChatMember | null>;
  upsertAll(members: readonly ChatMember[]): Promise<void>;
}
