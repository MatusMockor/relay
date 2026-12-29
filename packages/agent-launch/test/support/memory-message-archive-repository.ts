import type { MessageArchiveRepository, SourceContainer, SourceMessage } from '../../src';

interface ArchivedMessage {
  container: SourceContainer;
  message: SourceMessage;
}

const messageKey = (container: SourceContainer, message: SourceMessage): string =>
  JSON.stringify([container.kind, container.containerId, message.id]);

const newestFirst = (left: ArchivedMessage, right: ArchivedMessage): number =>
  Date.parse(right.message.sentAt) - Date.parse(left.message.sentAt);

export class MemoryMessageArchiveRepository implements MessageArchiveRepository {
  refusal: Error | null = null;
  private readonly archived = new Map<string, ArchivedMessage>();

  save(container: SourceContainer, messages: SourceMessage[], _archivedAt: string): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    for (const message of messages) {
      this.archived.set(messageKey(container, message), structuredClone({ container, message }));
    }
    return Promise.resolve();
  }

  search(query: string, limit: number): Promise<ArchivedMessage[]> {
    const needle = query.toLowerCase();
    const found = [...this.archived.values()]
      .filter(({ message }) => message.text.toLowerCase().includes(needle))
      .sort(newestFirst)
      .slice(0, limit);
    return Promise.resolve(structuredClone(found));
  }
}
