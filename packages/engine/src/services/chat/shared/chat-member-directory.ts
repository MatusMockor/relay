import type { ChatConnectionId, ChatExternalId, ChatMember } from '@relay/shared/domain';
import type { ChatConnectionRecord, RemoteChatMember } from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatGateway } from './chat-gateway';

export type ChatMembersById = ReadonlyMap<ChatExternalId, ChatMember>;

export const NO_CHAT_MEMBERS: ChatMembersById = new Map();

const UNKNOWN_RETRY_MS = 60 * 60 * 1_000;

export const toChatMember = (
  connection: Pick<ChatConnectionRecord, 'id' | 'selfMemberId'>,
  remote: RemoteChatMember,
): ChatMember => ({
  ...remote,
  connectionId: connection.id,
  isSelf: remote.id === connection.selfMemberId,
});

export class ChatMemberDirectory {
  private readonly unknownUntil = new Map<string, number>();

  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'clock' | 'logger'>,
    private readonly gateway: ChatGateway,
  ) {}

  async resolve(
    connection: ChatConnectionRecord,
    ids: Iterable<ChatExternalId>,
  ): Promise<ChatMembersById> {
    const members = new Map<ChatExternalId, ChatMember>();
    for (const id of new Set(ids)) {
      const member = await this.find(connection, id);
      if (member !== null) {
        members.set(id, member);
      }
    }
    return members;
  }

  async refresh(connection: ChatConnectionRecord, id: ChatExternalId): Promise<ChatMember | null> {
    const remote = await this.gateway.fetch(connection.id, (provider, access) =>
      provider.member(access, id),
    );
    if (remote === null) {
      return null;
    }
    const member = toChatMember(connection, remote);
    await this.deps.repositories.members.upsertAll([member]);
    return member;
  }

  private async find(
    connection: ChatConnectionRecord,
    id: ChatExternalId,
  ): Promise<ChatMember | null> {
    const stored = await this.deps.repositories.members.findById(connection.id, id);
    if (stored !== null || this.isKnownUnknown(connection.id, id)) {
      return stored;
    }
    const fetched = await this.refresh(connection, id).catch((error: unknown) => {
      this.deps.logger.debug('Failed to look up a chat member', {
        connectionId: connection.id,
        error,
      });
      return null;
    });
    if (fetched === null) {
      this.unknownUntil.set(this.keyOf(connection.id, id), this.now() + UNKNOWN_RETRY_MS);
    }
    return fetched;
  }

  private isKnownUnknown(connectionId: ChatConnectionId, id: ChatExternalId): boolean {
    return (this.unknownUntil.get(this.keyOf(connectionId, id)) ?? 0) > this.now();
  }

  private keyOf(connectionId: ChatConnectionId, id: ChatExternalId): string {
    return `${connectionId}:${id}`;
  }

  private now(): number {
    return this.deps.clock.now().getTime();
  }
}
