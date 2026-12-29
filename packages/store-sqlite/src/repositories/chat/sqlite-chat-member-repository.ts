import type { ChatMemberRepository } from '@relay/engine';
import type { ChatConnectionId, ChatExternalId, ChatMember } from '@relay/shared/domain';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import { toChatMember, toChatMemberRow } from '../../mappers/chat-directory-mapper';
import { chatMembers } from '../../schema';
import { chunked } from '../chunked';

const ROWS_PER_INSERT = 100;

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
      chunked(members, ROWS_PER_INSERT).forEach((chunk) => {
        db.insert(chatMembers)
          .values(chunk.map(toChatMemberRow))
          .onConflictDoUpdate({
            target: [chatMembers.connectionId, chatMembers.id],
            set: {
              displayName: sql`excluded.display_name`,
              avatarUrl: sql`excluded.avatar_url`,
              isBot: sql`excluded.is_bot`,
              isSelf: sql`excluded.is_self`,
            },
          })
          .run();
      });
    });
  }
}
