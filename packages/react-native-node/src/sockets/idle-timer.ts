export class IdleTimer {
  private delay = 0;
  private handle: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly fire: () => void) {}

  set(delay: number): void {
    this.delay = Number.isFinite(delay) && delay > 0 ? delay : 0;
    this.touch();
  }

  touch(): void {
    this.stop();
    if (this.delay === 0) {
      return;
    }
    this.handle = setTimeout(this.fire, this.delay);
  }

  stop(): void {
    if (this.handle === undefined) {
      return;
    }
    clearTimeout(this.handle);
    this.handle = undefined;
  }
}
