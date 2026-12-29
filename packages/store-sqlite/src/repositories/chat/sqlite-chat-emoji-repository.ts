import type { ChatEmojiRepository } from '@relay/engine';
import type { ChatConnectionId, ChatCustomEmoji } from '@relay/shared/domain';
import { asc, eq, sql } from 'drizzle-orm';
import type { SqliteExecutor } from '../../executor/sqlite-executor';
import { toChatEmoji } from '../../mappers/chat-directory-mapper';
import { chatEmoji } from '../../schema';
import { chunked } from '../chunked';
import { assertEmojiOwnership } from './chat-ownership';

const ROWS_PER_INSERT = 100;

export class SqliteChatEmojiRepository implements ChatEmojiRepository {
  constructor(private readonly executor: SqliteExecutor) {}

  listByConnection(connectionId: ChatConnectionId): Promise<ChatCustomEmoji[]> {
    return this.executor.read((db) =>
      db
        .select()
        .from(chatEmoji)
        .where(eq(chatEmoji.connectionId, connectionId))
        .orderBy(asc(chatEmoji.name))
        .all()
        .map(toChatEmoji),
    );
  }

  replaceAll(connectionId: ChatConnectionId, emoji: readonly ChatCustomEmoji[]): Promise<void> {
    return this.executor.execute((db) => {
      assertEmojiOwnership(connectionId, emoji);
      db.delete(chatEmoji).where(eq(chatEmoji.connectionId, connectionId)).run();
      chunked(emoji, ROWS_PER_INSERT).forEach((chunk) => {
        db.insert(chatEmoji)
          .values(chunk.map(({ name, url }) => ({ connectionId, name, url })))
          .onConflictDoUpdate({
            target: [chatEmoji.connectionId, chatEmoji.name],
            set: { url: sql`excluded.url` },
          })
          .run();
      });
    });
  }
}
