export interface AttachmentReadOptions {
  readonly sourceFallbackMaxBytes: number | null;
}

export const DEFAULT_ATTACHMENT_READ_OPTIONS: AttachmentReadOptions = {
  sourceFallbackMaxBytes: null,
};
