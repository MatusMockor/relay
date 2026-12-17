import type { MessageAttachmentLookup } from '@relay/engine';
import type { AttachmentId, Message, UserId } from '@relay/shared/domain';
import { and, eq, sql } from 'drizzle-orm';
import type { SqliteExecutor } from '../executor/sqlite-executor';
import { messages } from '../schema';
import { hydrateMessages } from './message-hydrator';

export class SqliteMessageAttachmentLookup implements MessageAttachmentLookup {
  constructor(private readonly executor: SqliteExecutor) {}

  findByAttachmentId(userId: UserId, attachmentId: AttachmentId): Promise<Message | null> {
    return this.executor.execute((db) => {
      const row = db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.userId, userId),
            sql`${messages.attachments} != '[]'`,
            sql`instr(${messages.attachments}, ${attachmentId}) > 0`,
            sql`exists (select 1 from json_each(${messages.attachments}) where json_extract(json_each.value, '$.id') = ${attachmentId})`,
          ),
        )
        .get();
      if (row === undefined) {
        return null;
      }
      return hydrateMessages(db, [row])[0] ?? null;
    });
  }
}
