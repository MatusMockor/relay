const DEFAULT_CAPACITY = 10_000;

export class SeenEvents {
  private readonly ids = new Set<string>();

  constructor(private readonly capacity: number = DEFAULT_CAPACITY) {}

  addIfNew(id: string): boolean {
    if (this.ids.has(id)) {
      return false;
    }
    this.ids.add(id);
    this.trim();
    return true;
  }

  private trim(): void {
    if (this.ids.size <= this.capacity) {
      return;
    }
    const [oldest] = this.ids;
    if (oldest !== undefined) {
      this.ids.delete(oldest);
    }
  }
}
