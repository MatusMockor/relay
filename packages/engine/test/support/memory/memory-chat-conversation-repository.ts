import type { ChatConnectionId, ChatConversation, ChatConversationId } from '@relay/shared/domain';
import type {
  ChatConversationActivity,
  ChatConversationEntry,
  ChatConversationRepository,
} from '../../../src';
import type { MemoryChatTables } from './memory-chat-tables';

const NEW_CONVERSATION = {
  visible: false,
  lastReadTs: null,
  latest: null,
  unreadCount: 0,
  mentionCount: 0,
};

const byRecency = (left: ChatConversation, right: ChatConversation): number =>
  (right.latest?.ts ?? '').localeCompare(left.latest?.ts ?? '') || right.id.localeCompare(left.id);

export class MemoryChatConversationRepository implements ChatConversationRepository {
  constructor(private readonly tables: MemoryChatTables) {}

  list(): Promise<ChatConversation[]> {
    return Promise.resolve([...this.tables.conversations.values()].sort(byRecency));
  }

  async listByConnection(connectionId: ChatConnectionId): Promise<ChatConversation[]> {
    const conversations = await this.list();
    return conversations.filter((conversation) => conversation.connectionId === connectionId);
  }

  async listUnread(): Promise<ChatConversation[]> {
    const conversations = await this.list();
    return conversations.filter(({ unreadCount, archived }) => unreadCount > 0 && !archived);
  }

  findById(id: ChatConversationId): Promise<ChatConversation | null> {
    return Promise.resolve(this.tables.conversations.get(id) ?? null);
  }

  upsert(entry: ChatConversationEntry): Promise<ChatConversation> {
    const stored = this.tables.conversations.get(entry.id) ?? NEW_CONVERSATION;
    return Promise.resolve(this.store({ ...stored, ...entry }));
  }

  async replaceDirectory(
    connectionId: ChatConnectionId,
    entries: readonly ChatConversationEntry[],
  ): Promise<void> {
    const kept = new Set(entries.map(({ id }) => id));
    const stored = await this.listByConnection(connectionId);
    stored.filter(({ id }) => !kept.has(id)).forEach(({ id }) => this.tables.dropConversation(id));
    await Promise.all(entries.map((entry) => this.upsert(entry)));
  }

  setVisible(id: ChatConversationId, visible: boolean): Promise<ChatConversation | null> {
    return this.change(id, { visible });
  }

  recordActivity(
    id: ChatConversationId,
    activity: ChatConversationActivity,
  ): Promise<ChatConversation | null> {
    return this.change(id, activity);
  }

  deleteWithMessages(id: ChatConversationId): Promise<boolean> {
    return Promise.resolve(this.tables.dropConversation(id));
  }

  private change(
    id: ChatConversationId,
    patch: ChatConversationActivity & { readonly visible?: boolean },
  ): Promise<ChatConversation | null> {
    const stored = this.tables.conversations.get(id);
    return Promise.resolve(stored === undefined ? null : this.store({ ...stored, ...patch }));
  }

  private store(conversation: ChatConversation): ChatConversation {
    this.tables.conversations.set(conversation.id, conversation);
    return conversation;
  }
}
