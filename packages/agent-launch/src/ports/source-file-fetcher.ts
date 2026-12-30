import type { SourceAttachment, SourceKind } from '../contract';

export interface SourceFile {
  bytes: Uint8Array;
  contentType: string | null;
}

export interface SourceFileFetcher {
  fetch(kind: SourceKind, attachment: SourceAttachment, maxBytes: number): Promise<SourceFile>;
}
