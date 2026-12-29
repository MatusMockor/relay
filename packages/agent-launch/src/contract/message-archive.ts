import type { SourceContainer, SourceMessage } from './source';

export interface MessageArchiveRepository {
  save(container: SourceContainer, messages: SourceMessage[], archivedAt: string): Promise<void>;
  search(
    query: string,
    limit: number,
  ): Promise<{ container: SourceContainer; message: SourceMessage }[]>;
}
