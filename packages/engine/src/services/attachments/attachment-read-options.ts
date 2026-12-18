export interface AttachmentReadOptions {
  readonly sourceFallbackMaxBytes: number | null;
  readonly cacheBytes: number;
  readonly cacheEntries: number;
  readonly cacheTtlMs: number;
}

export const DEFAULT_ATTACHMENT_READ_OPTIONS: AttachmentReadOptions = {
  sourceFallbackMaxBytes: null,
  cacheBytes: 64 * 1024 * 1024,
  cacheEntries: 100,
  cacheTtlMs: 15 * 60_000,
};
