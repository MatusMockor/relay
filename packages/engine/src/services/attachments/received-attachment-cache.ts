import type { AttachmentId, UserId } from '@relay/shared/domain';
import type { AttachmentContent } from '../../model/attachment';
import type { Clock } from '../../ports/clock';

export interface ReceivedAttachmentCacheLimits {
  readonly maxBytes: number;
  readonly maxEntries: number;
  readonly ttlMs: number;
}

interface CachedAttachment {
  readonly content: AttachmentContent;
  readonly bytes: number;
  readonly expiresAt: number;
}

const keyOf = (userId: UserId, attachmentId: AttachmentId): string => `${userId}:${attachmentId}`;

export class ReceivedAttachmentCache {
  private readonly entries = new Map<string, CachedAttachment>();
  private totalBytes = 0;

  constructor(
    private readonly clock: Clock,
    private readonly limits: ReceivedAttachmentCacheLimits,
  ) {}

  get(userId: UserId, attachmentId: AttachmentId): AttachmentContent | null {
    const key = keyOf(userId, attachmentId);
    const cached = this.entries.get(key);
    if (cached === undefined) {
      return null;
    }
    this.remove(key);
    if (cached.expiresAt <= this.now()) {
      return null;
    }
    this.insert(key, cached);
    return cached.content;
  }

  set(userId: UserId, attachmentId: AttachmentId, content: AttachmentContent): void {
    const key = keyOf(userId, attachmentId);
    this.remove(key);
    const bytes = content.content.byteLength;
    if (this.limits.maxEntries <= 0 || bytes > this.limits.maxBytes) {
      return;
    }
    this.insert(key, { content, bytes, expiresAt: this.now() + this.limits.ttlMs });
    this.evict();
  }

  size(): number {
    return this.entries.size;
  }

  bytes(): number {
    return this.totalBytes;
  }

  private insert(key: string, cached: CachedAttachment): void {
    this.entries.set(key, cached);
    this.totalBytes += cached.bytes;
  }

  private remove(key: string): void {
    const cached = this.entries.get(key);
    if (cached === undefined) {
      return;
    }
    this.entries.delete(key);
    this.totalBytes -= cached.bytes;
  }

  private evict(): void {
    for (const key of this.entries.keys()) {
      if (this.totalBytes <= this.limits.maxBytes && this.entries.size <= this.limits.maxEntries) {
        return;
      }
      this.remove(key);
    }
  }

  private now(): number {
    return this.clock.now().getTime();
  }
}
