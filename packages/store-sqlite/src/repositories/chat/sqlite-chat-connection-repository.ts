import type {
  ChatConnectionPreferences,
  ChatConnectionRecord,
  ChatConnectionRepository,
  ChatConnectionStatusChange,
} from '@relay/engine';
import type { ChatConnectionId } from '@relay/shared/domain';
import { asc, eq } from 'drizzle-orm';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import { toChatConnectionRecord, toChatConnectionRow } from '../../mappers/chat-connection-mapper';
import { type ChatConnectionRow, chatConnections as connections } from '../../schema';

export class SqliteChatConnectionRepository implements ChatConnectionRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  list(): Promise<ChatConnectionRecord[]> {
    return this.executor.read((db) =>
      db
        .select()
        .from(connections)
        .orderBy(asc(connections.createdAt), asc(connections.id))
        .all()
        .map(toChatConnectionRecord),
    );
  }

  findById(id: ChatConnectionId): Promise<ChatConnectionRecord | null> {
    return this.executor.read((db) => {
      const row = db.select().from(connections).where(eq(connections.id, id)).get();
      return row === undefined ? null : toChatConnectionRecord(row);
    });
  }

  save(record: ChatConnectionRecord): Promise<ChatConnectionRecord> {
    return this.executor.execute((db) => {
      const row = toChatConnectionRow(record);
      const { id: _id, createdAt: _createdAt, ...changes } = row;
      return toChatConnectionRecord(
        db
          .insert(connections)
          .values(row)
          .onConflictDoUpdate({ target: connections.id, set: changes })
          .returning()
          .get(),
      );
    });
  }

  recordStatus(
    id: ChatConnectionId,
    { status, lastError, updatedAt }: ChatConnectionStatusChange,
  ): Promise<ChatConnectionRecord | null> {
    return this.update(id, { status, lastError, updatedAt });
  }

  updatePreferences(
    id: ChatConnectionId,
    { agentAccess, showAll, updatedAt }: ChatConnectionPreferences,
  ): Promise<ChatConnectionRecord | null> {
    return this.update(id, {
      updatedAt,
      ...(agentAccess === undefined ? {} : { agentAccess }),
      ...(showAll === undefined ? {} : { showAll }),
    });
  }

  deleteWithData(id: ChatConnectionId): Promise<boolean> {
    return this.executor.execute(
      (db) => db.delete(connections).where(eq(connections.id, id)).run().changes > 0,
    );
  }

  private update(
    id: ChatConnectionId,
    changes: Partial<ChatConnectionRow>,
  ): Promise<ChatConnectionRecord | null> {
    return this.executor.execute((db) => {
      const [row] = db
        .update(connections)
        .set(changes)
        .where(eq(connections.id, id))
        .returning()
        .all();
      return row === undefined ? null : toChatConnectionRecord(row);
    });
  }
}
