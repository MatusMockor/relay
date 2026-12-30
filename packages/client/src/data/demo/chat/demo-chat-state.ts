import type {
  ChatConnection,
  ChatConnectionId,
  ChatConversation,
  ChatConversationId,
  ChatCustomEmoji,
  ChatMember,
  ChatMessage,
  ChatMessageId,
  ChatTs,
  MarkChatThreadReadInput,
} from '@relay/shared';
import { chatConversationId, compareChatTs, parseChatMessageId } from '@relay/shared';
import { MailClientError } from '../../errors';
import { type DemoChatWorkspace, demoLatestOf } from './demo-chat-build';

const missing = (message: string) => new MailClientError({ code: 'not_found', message });

export class DemoChatState {
  private connections: readonly ChatConnection[] = [];
  private conversations: readonly ChatConversation[] = [];
  private members: readonly ChatMember[] = [];
  private emoji: readonly ChatCustomEmoji[] = [];
  private readonly messages = new Map<ChatConversationId, readonly ChatMessage[]>();
  private readonly threadReads = new Map<string, ChatTs>();

  add(workspace: DemoChatWorkspace): void {
    this.connections = [...this.connections, workspace.connection];
    this.conversations = [...this.conversations, ...workspace.conversations];
    this.members = [...this.members, ...workspace.members];
    this.emoji = [...this.emoji, ...workspace.emoji];
    workspace.messages.forEach((messages, id) => this.messages.set(id, messages));
  }

  remove(connectionId: ChatConnectionId): void {
    this.connection(connectionId);
    this.conversations
      .filter((conversation) => conversation.connectionId === connectionId)
      .forEach((conversation) => this.messages.delete(conversation.id));
    this.connections = this.connections.filter((item) => item.id !== connectionId);
    this.conversations = this.conversations.filter((item) => item.connectionId !== connectionId);
    this.members = this.members.filter((item) => item.connectionId !== connectionId);
    this.emoji = this.emoji.filter((item) => item.connectionId !== connectionId);
  }

  listConnections(): ChatConnection[] {
    return [...this.connections];
  }

  listConversations(): ChatConversation[] {
    return [...this.conversations];
  }

  listMembers(connectionId: ChatConnectionId): ChatMember[] {
    return this.members.filter((member) => member.connectionId === connectionId);
  }

  listEmoji(connectionId: ChatConnectionId): ChatCustomEmoji[] {
    return this.emoji.filter((emoji) => emoji.connectionId === connectionId);
  }

  nameOf(connectionId: ChatConnectionId, externalId: string): string {
    const member = this.listMembers(connectionId).find((item) => item.id === externalId);
    const conversation = this.conversations.find(
      (item) => item.id === chatConversationId(connectionId, externalId),
    );
    return member?.displayName ?? conversation?.name ?? externalId;
  }

  connection(id: ChatConnectionId): ChatConnection {
    const found = this.connections.find((item) => item.id === id);
    if (found === undefined) {
      throw missing('Pripojenie neexistuje');
    }
    return found;
  }

  conversation(id: ChatConversationId): ChatConversation {
    const found = this.conversations.find((item) => item.id === id);
    if (found === undefined) {
      throw missing('Konverzácia neexistuje');
    }
    return found;
  }

  message(id: ChatMessageId): ChatMessage {
    const { conversationId } = parseChatMessageId(id);
    const found = this.messagesOf(conversationId).find((message) => message.id === id);
    if (found === undefined) {
      throw missing('Správa neexistuje');
    }
    return found;
  }

  messagesOf(id: ChatConversationId): readonly ChatMessage[] {
    return this.messages.get(id) ?? [];
  }

  threadReadTs(id: ChatConversationId, threadTs: ChatTs): ChatTs | null {
    return this.threadReads.get(`${id}:${threadTs}`) ?? null;
  }

  readThread({ conversationId, threadTs, ts }: MarkChatThreadReadInput): void {
    const readTs = this.threadReadTs(conversationId, threadTs);
    if (readTs === null || compareChatTs(ts, readTs) > 0) {
      this.threadReads.set(`${conversationId}:${threadTs}`, ts);
    }
  }

  allMessages(): ChatMessage[] {
    return [...this.messages.values()].flat();
  }

  updateConnection(id: ChatConnectionId, patch: Partial<ChatConnection>): ChatConnection {
    const next = { ...this.connection(id), ...patch };
    this.connections = this.connections.map((item) => (item.id === id ? next : item));
    return next;
  }

  updateConversation(id: ChatConversationId, patch: Partial<ChatConversation>): ChatConversation {
    const next = { ...this.conversation(id), ...patch };
    this.conversations = this.conversations.map((item) => (item.id === id ? next : item));
    return next;
  }

  saveMessages(id: ChatConversationId, messages: readonly ChatMessage[]): void {
    this.messages.set(id, messages);
    this.updateConversation(id, { latest: demoLatestOf(messages) });
  }

  replaceMessage(id: ChatMessageId, patch: Partial<ChatMessage>): ChatMessage {
    const next = { ...this.message(id), ...patch };
    this.saveMessages(
      next.conversationId,
      this.messagesOf(next.conversationId).map((message) => (message.id === id ? next : message)),
    );
    return next;
  }
}
