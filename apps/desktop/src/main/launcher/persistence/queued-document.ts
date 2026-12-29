import type { JsonDocument } from '@relay/local-runtime';

export class QueuedDocument<Value> {
  private cached: Value | null = null;
  private pending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly document: JsonDocument<Value>,
    private readonly empty: Value,
  ) {}

  async read(): Promise<Value> {
    this.cached ??= (await this.document.read()) ?? this.empty;
    return this.cached;
  }

  update(change: (current: Value) => Value): Promise<void> {
    const next = this.pending.then(async () => {
      const changed = change(await this.read());
      await this.document.write(changed);
      this.cached = changed;
    });
    this.pending = next.catch(() => undefined);
    return next;
  }
}
