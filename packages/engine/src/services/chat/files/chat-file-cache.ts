import type { ChatConnectionId, ChatFileContent } from '@relay/shared/domain';
import type { Clock } from '../../../ports/clock';

export interface ChatFileCacheLimits {
  readonly maxBytes: number;
  readonly ttlMs: number;
}

export const CHAT_FILE_CACHE_LIMITS: ChatFileCacheLimits = {
  maxBytes: 64 * 1024 * 1024,
  ttlMs: 10 * 60 * 1_000,
};

interface CachedFile {
  readonly connectionId: ChatConnectionId;
  readonly content: ChatFileContent;
  readonly storedAt: number;
}

export class ChatFileCache {
  private readonly files = new Map<string, CachedFile>();

  constructor(
    private readonly clock: Clock,
    private readonly limits: ChatFileCacheLimits = CHAT_FILE_CACHE_LIMITS,
  ) {}

  get(key: string): ChatFileContent | null {
    this.dropExpired();
    return this.files.get(key)?.content ?? null;
  }

  set(key: string, connectionId: ChatConnectionId, content: ChatFileContent): void {
    this.files.delete(key);
    this.files.set(key, { connectionId, content, storedAt: this.clock.now().getTime() });
    this.dropExpired();
    this.dropOverflow();
  }

  dropConnection(connectionId: ChatConnectionId): void {
    this.dropWhere((file) => file.connectionId === connectionId);
  }

  clear(): void {
    this.files.clear();
  }

  private dropExpired(): void {
    const oldest = this.clock.now().getTime() - this.limits.ttlMs;
    this.dropWhere(({ storedAt }) => storedAt <= oldest);
  }

  private dropOverflow(): void {
    let size = [...this.files.values()].reduce(
      (total, { content }) => total + content.bytes.byteLength,
      0,
    );
    for (const [key, { content }] of [...this.files]) {
      if (size <= this.limits.maxBytes) {
        return;
      }
      this.files.delete(key);
      size -= content.bytes.byteLength;
    }
  }

  private dropWhere(matches: (file: CachedFile) => boolean): void {
    [...this.files].filter(([, file]) => matches(file)).forEach(([key]) => this.files.delete(key));
  }
}
