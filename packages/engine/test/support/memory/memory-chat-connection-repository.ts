import type { ChatConnectionId } from '@relay/shared/domain';
import type {
  ChatConnectionPreferences,
  ChatConnectionRecord,
  ChatConnectionRepository,
  ChatConnectionStatusChange,
} from '../../../src';
import type { MemoryChatTables } from './memory-chat-tables';

export class MemoryChatConnectionRepository implements ChatConnectionRepository {
  constructor(private readonly tables: MemoryChatTables) {}

  list(): Promise<ChatConnectionRecord[]> {
    return Promise.resolve(
      [...this.tables.connections.values()].sort(
        (left, right) =>
          left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
      ),
    );
  }

  findById(id: ChatConnectionId): Promise<ChatConnectionRecord | null> {
    return Promise.resolve(this.tables.connections.get(id) ?? null);
  }

  save(record: ChatConnectionRecord): Promise<ChatConnectionRecord> {
    this.tables.connections.set(record.id, record);
    return Promise.resolve(record);
  }

  recordStatus(
    id: ChatConnectionId,
    change: ChatConnectionStatusChange,
  ): Promise<ChatConnectionRecord | null> {
    return this.change(id, (record) => ({ ...record, ...change }));
  }

  updatePreferences(
    id: ChatConnectionId,
    { agentAccess, showAll, updatedAt }: ChatConnectionPreferences,
  ): Promise<ChatConnectionRecord | null> {
    return this.change(id, (record) => ({
      ...record,
      agentAccess: agentAccess ?? record.agentAccess,
      showAll: showAll ?? record.showAll,
      updatedAt,
    }));
  }

  deleteWithData(id: ChatConnectionId): Promise<boolean> {
    return Promise.resolve(this.tables.dropConnection(id));
  }

  private async change(
    id: ChatConnectionId,
    apply: (record: ChatConnectionRecord) => ChatConnectionRecord,
  ): Promise<ChatConnectionRecord | null> {
    const record = await this.findById(id);
    return record === null ? null : this.save(apply(record));
  }
}
