import type { AttachmentId, AttachmentMeta } from '@relay/shared';
import { previewTypeOf } from '../attachment-kind';
import type { BlobLoader } from '../use-blob-action';

export const PREFETCH_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 24;
const DEFAULT_MAX_BYTES = 32 * 1024 * 1024;

interface CacheEntry {
  readonly promise: Promise<Blob>;
  bytes: number;
}

export interface AttachmentBlobCacheLimits {
  readonly maxEntries?: number;
  readonly maxBytes?: number;
}

export class AttachmentBlobCache {
  private readonly entries = new Map<AttachmentId, CacheEntry>();
  private readonly maxEntries: number;
  private readonly maxBytes: number;
  private totalBytes = 0;

  constructor(
    private readonly loadBlob: BlobLoader,
    limits: AttachmentBlobCacheLimits = {},
  ) {
    this.maxEntries = limits.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.maxBytes = limits.maxBytes ?? DEFAULT_MAX_BYTES;
  }

  readonly load: BlobLoader = (attachment: AttachmentMeta) => {
    const cached = this.entries.get(attachment.id);
    if (cached !== undefined) {
      this.touch(attachment.id, cached);
      return cached.promise;
    }
    const pending = this.loadBlob(attachment);
    const entry: CacheEntry = { promise: pending, bytes: 0 };
    this.entries.set(attachment.id, entry);
    this.evict(attachment.id);
    pending.then(
      (blob) => {
        if (this.entries.get(attachment.id) !== entry) {
          return;
        }
        if (blob.size > this.maxBytes) {
          this.remove(attachment.id);
          return;
        }
        entry.bytes = blob.size;
        this.totalBytes += blob.size;
        this.evict(attachment.id);
      },
      () => {
        if (this.entries.get(attachment.id) === entry) {
          this.remove(attachment.id);
        }
      },
    );
    return pending;
  };

  readonly prefetch = (attachment: AttachmentMeta): void => {
    if (previewTypeOf(attachment) === null || attachment.size > PREFETCH_MAX_BYTES) {
      return;
    }
    void this.load(attachment).catch(() => undefined);
  };

  private touch(id: AttachmentId, entry: CacheEntry): void {
    this.entries.delete(id);
    this.entries.set(id, entry);
  }

  private remove(id: AttachmentId): void {
    const existing = this.entries.get(id);
    if (existing === undefined) {
      return;
    }
    this.entries.delete(id);
    this.totalBytes -= existing.bytes;
  }

  private evict(keep: AttachmentId): void {
    for (const id of this.entries.keys()) {
      if (this.entries.size <= this.maxEntries && this.totalBytes <= this.maxBytes) {
        return;
      }
      if (id !== keep) {
        this.remove(id);
      }
    }
  }
}
