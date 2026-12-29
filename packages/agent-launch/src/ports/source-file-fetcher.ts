import type { SourceAttachment, SourceKind } from '../contract';

export interface SourceFileFetcher {
  fetch(kind: SourceKind, attachment: SourceAttachment, maxBytes: number): Promise<Uint8Array>;
}
