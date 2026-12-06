export interface AttachmentUpload {
  readonly filename: string;
  readonly contentType: string;
  readonly content: Uint8Array;
}

export interface AttachmentContent {
  readonly filename: string | null;
  readonly contentType: string;
  readonly content: Uint8Array;
}

export interface SourceAttachmentMeta {
  readonly filename: string | null;
  readonly contentType: string;
  readonly contentId: string | null;
}

export interface StreamedAttachment {
  readonly filename: string | null;
  readonly contentType: string;
  readonly bytes: number;
}
