export class EventBus<Event> {
  private readonly listeners = new Set<(event: Event) => void>();

  get listenerCount(): number {
    return this.listeners.size;
  }

  subscribe(listener: (event: Event) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(event: Event): void {
    for (const listener of [...this.listeners]) {
      listener(event);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
