import type { ChatMemberRepository } from '@relay/engine';
import type { ChatConnectionId, ChatExternalId, ChatMember } from '@relay/shared/domain';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { RelayDb } from '../../database/sqlite-database';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import { toChatMember, toChatMemberRow } from '../../mappers/chat-directory-mapper';
import { chatMembers } from '../../schema';
import { chunked } from '../chunked';
import { lastByKey } from './last-by-key';

const ROWS_PER_INSERT = 100;

const replaceMembers = (
  db: RelayDb,
  connectionId: ChatConnectionId,
  members: readonly ChatMember[],
): void => {
  const unique = lastByKey(members, ({ id }) => id);
  chunked(unique, ROWS_PER_INSERT).forEach((chunk) => {
    const ids = chunk.map(({ id }) => id);
    db.delete(chatMembers)
      .where(and(eq(chatMembers.connectionId, connectionId), inArray(chatMembers.id, ids)))
      .run();
    db.insert(chatMembers).values(chunk.map(toChatMemberRow)).run();
  });
};

export class SqliteChatMemberRepository implements ChatMemberRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  listByConnection(connectionId: ChatConnectionId): Promise<ChatMember[]> {
    return this.executor.read((db) =>
      db
        .select()
        .from(chatMembers)
        .where(eq(chatMembers.connectionId, connectionId))
        .orderBy(asc(chatMembers.displayName), asc(chatMembers.id))
        .all()
        .map(toChatMember),
    );
  }

  findById(connectionId: ChatConnectionId, memberId: ChatExternalId): Promise<ChatMember | null> {
    return this.executor.read((db) => {
      const row = db
        .select()
        .from(chatMembers)
        .where(and(eq(chatMembers.connectionId, connectionId), eq(chatMembers.id, memberId)))
        .get();
      return row === undefined ? null : toChatMember(row);
    });
  }

  upsertAll(members: readonly ChatMember[]): Promise<void> {
    return this.executor.execute((db) => {
      new Set(members.map(({ connectionId }) => connectionId)).forEach((connectionId) => {
        const own = members.filter((member) => member.connectionId === connectionId);
        replaceMembers(db, connectionId, own);
      });
    });
  }
}
