export class MemoryIntersectionObserver {
  static readonly active = new Set<MemoryIntersectionObserver>();
  readonly root: Element | Document | null;
  private target: Element | null = null;

  constructor(
    private readonly notify: (entries: readonly { readonly isIntersecting: boolean }[]) => void,
    options: IntersectionObserverInit = {},
  ) {
    this.root = options.root ?? null;
  }

  observe(target: Element): void {
    this.target = target;
    MemoryIntersectionObserver.active.add(this);
  }

  disconnect(): void {
    MemoryIntersectionObserver.active.delete(this);
  }

  static reachEnd(isIntersecting = true): void {
    [...MemoryIntersectionObserver.active].forEach((observer) => {
      if (observer.target?.isConnected !== true) {
        return;
      }
      observer.notify([{ isIntersecting }]);
    });
  }
}
