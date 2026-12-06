import type { AttachmentChunkSink } from '@relay/engine';

export class SinkGuard {
  private failure: { readonly error: unknown } | null = null;

  constructor(private readonly sink: AttachmentChunkSink) {}

  readonly deliver: AttachmentChunkSink = async (chunk) => {
    try {
      await this.sink(chunk);
    } catch (error) {
      this.failure = { error };
      throw error;
    }
  };

  rethrow(error: unknown): never {
    throw this.failure === null ? error : this.failure.error;
  }
}
