import type { MessageArchiveRepository, SourceContainer, SourceMessage } from '@relay/agent-launch';
import { and, desc, like } from 'drizzle-orm';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { archivedMessages } from './schema';
import { toSearchTerms, toSearchText } from './search-text';

const upsert = (
  db: Pick<BridgeDb, 'insert'>,
  container: SourceContainer,
  message: SourceMessage,
  archivedAt: string,
): void => {
  const content = {
    container,
    message,
    searchText: toSearchText(message.text),
    sentAtMs: Date.parse(message.sentAt),
    archivedAt,
  };
  db.insert(archivedMessages)
    .values({
      kind: container.kind,
      containerId: container.containerId,
      messageId: message.id,
      ...content,
    })
    .onConflictDoUpdate({
      target: [archivedMessages.kind, archivedMessages.containerId, archivedMessages.messageId],
      set: content,
    })
    .run();
};

export class SqliteMessageArchiveRepository implements MessageArchiveRepository {
  constructor(private readonly db: BridgeDb) {}

  save(container: SourceContainer, messages: SourceMessage[], archivedAt: string): Promise<void> {
    return retryWhileBusy(() => {
      this.db.transaction((transaction) => {
        for (const message of messages) {
          upsert(transaction, container, message, archivedAt);
        }
      });
    });
  }

  async search(
    query: string,
    limit: number,
  ): Promise<{ container: SourceContainer; message: SourceMessage }[]> {
    const terms = toSearchTerms(query);
    if (terms.length === 0 || limit < 1) {
      return [];
    }
    return this.db
      .select({ container: archivedMessages.container, message: archivedMessages.message })
      .from(archivedMessages)
      .where(and(...terms.map((term) => like(archivedMessages.searchText, `%${term}%`))))
      .orderBy(desc(archivedMessages.sentAtMs))
      .limit(limit);
  }
}
