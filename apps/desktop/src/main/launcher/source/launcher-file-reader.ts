import type {
  SourceAttachment,
  SourceFile,
  SourceFileFetcher,
  SourceKind,
} from '@relay/agent-launch';
import { NotFoundError } from '@relay/engine';

export interface LauncherFileReader {
  read(reference: string, maxBytes: number): Promise<SourceFile>;
}

export type LauncherFileReaders = Partial<Record<SourceKind, LauncherFileReader>>;

export class RelayFileFetcher implements SourceFileFetcher {
  constructor(private readonly readers: LauncherFileReaders) {}

  async fetch(
    kind: SourceKind,
    attachment: SourceAttachment,
    maxBytes: number,
  ): Promise<SourceFile> {
    const reader = this.readers[kind];
    if (reader === undefined) {
      throw new NotFoundError('Attachment reader', kind);
    }
    return reader.read(attachment.url, maxBytes);
  }
}
