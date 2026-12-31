import type {
  ChatConversationActivity,
  ChatConversationEntry,
  ChatConversationRepository,
} from '@relay/engine';
import type { ChatConnectionId, ChatConversation, ChatConversationId } from '@relay/shared/domain';
import { eq, inArray } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import {
  toChatActivityColumns,
  toChatConversation,
  toChatConversationEntryColumns,
} from '../../mappers/chat-conversation-mapper';
import { type ChatConversationRow, chatConversations as conversations } from '../../schema';
import { chunked } from '../chunked';
import { conversationListQuery, unreadConversationsQuery } from './chat-conversation-queries';
import { assertEntryOwnership } from './chat-ownership';

const findRow = (db: RelayDb, id: ChatConversationId): ChatConversation | null => {
  const row = db.select().from(conversations).where(eq(conversations.id, id)).get();
  return row === undefined ? null : toChatConversation(row);
};

const updateRow = (
  db: RelayDb,
  id: ChatConversationId,
  changes: Partial<ChatConversationRow>,
): ChatConversation | null => {
  const [row] = db
    .update(conversations)
    .set(changes)
    .where(eq(conversations.id, id))
    .returning()
    .all();
  return row === undefined ? null : toChatConversation(row);
};

const upsertEntry = (db: RelayDb, entry: ChatConversationEntry): ChatConversation => {
  const row = toChatConversationEntryColumns(entry);
  const { id: _id, connectionId: _connectionId, ...changes } = row;
  return toChatConversation(
    db
      .insert(conversations)
      .values(row)
      .onConflictDoUpdate({ target: conversations.id, set: changes })
      .returning()
      .get(),
  );
};

const deleteMissing = (
  db: RelayDb,
  connectionId: ChatConnectionId,
  entries: readonly ChatConversationEntry[],
): void => {
  const kept = new Set<string>(entries.map((entry) => entry.id));
  const missing = db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.connectionId, connectionId))
    .all()
    .map((row) => row.id)
    .filter((id) => !kept.has(id));
  chunked(missing).forEach((ids) => {
    db.delete(conversations).where(inArray(conversations.id, ids)).run();
  });
};

export class SqliteChatConversationRepository implements ChatConversationRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  list(): Promise<ChatConversation[]> {
    return this.executor.read((db) =>
      conversationListQuery(db, null).all().map(toChatConversation),
    );
  }

  listByConnection(connectionId: ChatConnectionId): Promise<ChatConversation[]> {
    return this.executor.read((db) =>
      conversationListQuery(db, connectionId).all().map(toChatConversation),
    );
  }

  listUnread(): Promise<ChatConversation[]> {
    return this.executor.read((db) => unreadConversationsQuery(db).all().map(toChatConversation));
  }

  findById(id: ChatConversationId): Promise<ChatConversation | null> {
    return this.executor.read((db) => findRow(db, id));
  }

  upsert(entry: ChatConversationEntry): Promise<ChatConversation> {
    return this.executor.execute((db) => {
      assertEntryOwnership(entry.connectionId, [entry]);
      return upsertEntry(db, entry);
    });
  }

  replaceDirectory(
    connectionId: ChatConnectionId,
    entries: readonly ChatConversationEntry[],
  ): Promise<void> {
    return this.executor.execute((db) => {
      assertEntryOwnership(connectionId, entries);
      entries.forEach((entry) => {
        upsertEntry(db, entry);
      });
      deleteMissing(db, connectionId, entries);
    });
  }

  setVisible(id: ChatConversationId, visible: boolean): Promise<ChatConversation | null> {
    return this.executor.execute((db) => updateRow(db, id, { visible }));
  }

  recordActivity(
    id: ChatConversationId,
    activity: ChatConversationActivity,
  ): Promise<ChatConversation | null> {
    return this.executor.execute((db) => {
      const changes = toChatActivityColumns(activity);
      if (Object.keys(changes).length === 0) {
        return findRow(db, id);
      }
      return updateRow(db, id, changes);
    });
  }

  deleteWithMessages(id: ChatConversationId): Promise<boolean> {
    return this.executor.execute(
      (db) => db.delete(conversations).where(eq(conversations.id, id)).run().changes > 0,
    );
  }
}
