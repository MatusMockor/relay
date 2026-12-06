export class ActiveSends {
  private readonly ids = new Set<string>();
  private readonly listeners = new Set<() => void>();

  add(id: string): void {
    this.ids.add(id);
    this.notify();
  }

  delete(id: string): void {
    if (!this.ids.delete(id)) {
      return;
    }
    this.notify();
  }

  snapshot(): ReadonlySet<string> {
    return new Set(this.ids);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((listener) => {
      listener();
    });
  }
}
