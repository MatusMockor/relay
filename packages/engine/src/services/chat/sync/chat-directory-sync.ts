import {
  type ChatConnectionId,
  type ChatConversation,
  chatConversationId,
  type ChatCustomEmoji,
} from '@relay/shared/domain';
import type {
  ChatConnectionRecord,
  ChatConversationEntry,
  RemoteChatConversation,
} from '../../../model/chat';
import type { ChatDeps } from '../../../ports/chat';
import type { ChatActivity } from '../shared/chat-activity';
import type { ChatGateway } from '../shared/chat-gateway';
import { type ChatMemberDirectory, toChatMember } from '../shared/chat-member-directory';

const isSameEntry = (stored: ChatConversation, entry: ChatConversationEntry): boolean =>
  stored.kind === entry.kind &&
  stored.name === entry.name &&
  stored.topic === entry.topic &&
  stored.memberId === entry.memberId &&
  stored.muted === entry.muted &&
  stored.archived === entry.archived;

const emojiKey = (emoji: readonly ChatCustomEmoji[]): string =>
  emoji
    .map(({ name, url }) => `${name} ${url}`)
    .sort()
    .join('\n');

export class ChatDirectorySync {
  constructor(
    private readonly deps: Pick<ChatDeps, 'repositories' | 'events'>,
    private readonly gateway: ChatGateway,
    private readonly directory: ChatMemberDirectory,
    private readonly activity: ChatActivity,
  ) {}

  async syncMembers(id: ChatConnectionId): Promise<void> {
    const connection = await this.gateway.connection(id);
    const remote = await this.gateway.call(id, (provider, access) => provider.members(access));
    await this.deps.repositories.members.upsertAll(
      remote.map((member) => toChatMember(connection, member)),
    );
    await this.deps.events.publish({ type: 'connection.changed', connectionId: id });
  }

  async syncConversations(id: ChatConnectionId): Promise<void> {
    const connection = await this.gateway.connection(id);
    const remote = await this.gateway.call(id, (provider, access) =>
      provider.conversations(access),
    );
    const entries = await this.entriesOf(connection, remote);
    const before = await this.deps.repositories.conversations.listByConnection(id);
    await this.deps.repositories.conversations.replaceDirectory(id, entries);
    await this.announce(before, entries);
    for (const { externalId, lastReadTs } of remote) {
      if (lastReadTs !== null) {
        await this.activity.refresh(chatConversationId(id, externalId), lastReadTs);
      }
    }
  }

  async syncEmoji(id: ChatConnectionId): Promise<void> {
    const remote = await this.gateway.call(id, (provider, access) => provider.customEmoji(access));
    const emoji = remote.map(({ name, url }) => ({ connectionId: id, name, url }));
    const stored = await this.deps.repositories.emoji.listByConnection(id);
    if (emojiKey(stored) === emojiKey(emoji)) {
      return;
    }
    await this.deps.repositories.emoji.replaceAll(id, emoji);
    await this.deps.events.publish({ type: 'emoji.changed', connectionId: id });
  }

  async entryOf(
    connection: ChatConnectionRecord,
    remote: RemoteChatConversation,
  ): Promise<ChatConversationEntry> {
    const { externalId, lastReadTs: _lastReadTs, ...details } = remote;
    const members =
      remote.memberId === null ? null : await this.directory.resolve(connection, [remote.memberId]);
    const memberName = members?.get(remote.memberId ?? '')?.displayName;
    return {
      ...details,
      id: chatConversationId(connection.id, externalId),
      connectionId: connection.id,
      name: remote.kind === 'direct' ? (memberName ?? remote.name) : remote.name,
    };
  }

  private async entriesOf(
    connection: ChatConnectionRecord,
    remote: readonly RemoteChatConversation[],
  ): Promise<ChatConversationEntry[]> {
    const entries: ChatConversationEntry[] = [];
    for (const conversation of remote) {
      entries.push(await this.entryOf(connection, conversation));
    }
    return entries;
  }

  private async announce(
    before: readonly ChatConversation[],
    entries: readonly ChatConversationEntry[],
  ): Promise<void> {
    const stored = new Map(before.map((conversation) => [conversation.id, conversation]));
    const kept = entries.filter(({ id }) => stored.has(id));
    if (kept.length !== entries.length || kept.length !== before.length) {
      await this.deps.events.publish({ type: 'reset' });
      return;
    }
    for (const entry of kept) {
      const previous = stored.get(entry.id);
      if (previous !== undefined && !isSameEntry(previous, entry)) {
        await this.deps.events.publish({
          type: 'conversation.changed',
          conversationId: entry.id,
        });
      }
    }
  }
}
