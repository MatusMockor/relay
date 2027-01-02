export interface CachedReply {
  readonly etag: string;
  readonly payload: unknown;
}

export class ReplyCache {
  private readonly replies = new Map<string, CachedReply>();

  get(path: string): CachedReply | undefined {
    return this.replies.get(path);
  }

  set(path: string, etag: string | undefined, payload: unknown): void {
    if (etag === undefined) {
      this.replies.delete(path);
      return;
    }
    this.replies.set(path, { etag, payload });
  }
}
