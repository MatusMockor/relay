import type { SourceKind, SourceMessage } from '../contract';
import type { T3Attachment } from './t3-upload';

export type MissingReason =
  | 'linked-machine'
  | 'not-an-image'
  | 'too-large'
  | 'too-many'
  | 'transfer-failed';

export interface MissingAttachment {
  name: string;
  reason: MissingReason;
}

export interface AttachedImages {
  attachments: T3Attachment[];
  missing: MissingAttachment[];
}

export interface AttachOptions {
  canUpload: boolean;
}

export interface ImageAttachments {
  attach(
    kind: SourceKind,
    messages: readonly SourceMessage[],
    options: AttachOptions,
  ): Promise<AttachedImages>;
}
