import type { Clock } from '../ports';

interface Entry<Value> {
  value: Value;
  loadedAt: number;
}

export class RefreshingCache<Value> {
  private readonly entries = new Map<string, Entry<Value>>();
  private readonly loading = new Map<string, Promise<Value>>();

  constructor(
    private readonly clock: Clock,
    private readonly freshForMs: number,
    private readonly load: (key: string) => Promise<Value>,
  ) {}

  peek(key: string): Value | null {
    return this.entries.get(key)?.value ?? null;
  }

  isFresh(key: string): boolean {
    const entry = this.entries.get(key);
    return entry !== undefined && this.clock.now().getTime() - entry.loadedAt < this.freshForMs;
  }

  read(key: string): Promise<Value> {
    const entry = this.entries.get(key);
    if (entry === undefined) {
      return this.refresh(key);
    }
    if (!this.isFresh(key)) {
      this.refresh(key).catch(() => undefined);
    }
    return Promise.resolve(entry.value);
  }

  async reload(key: string): Promise<Value> {
    await this.loading.get(key)?.catch(() => undefined);
    return this.refresh(key);
  }

  refresh(key: string): Promise<Value> {
    const running = this.loading.get(key);
    if (running !== undefined) {
      return running;
    }
    const loading = this.store(key).finally(() => {
      this.loading.delete(key);
    });
    this.loading.set(key, loading);
    return loading;
  }

  private async store(key: string): Promise<Value> {
    const value = await this.load(key);
    this.entries.set(key, { value, loadedAt: this.clock.now().getTime() });
    return value;
  }
}
