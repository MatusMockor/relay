export const RELAY_WRITE_WINDOW_BYTES = 262_144;

interface Waiter {
  readonly bytes: number;
  readonly resume: () => void;
}

export class WriteWindow {
  private reserved = 0;
  private failure: Error | undefined;
  private readonly waiters: Waiter[] = [];

  constructor(private readonly limit: number) {}

  get inFlight(): number {
    return this.reserved;
  }

  get failed(): Error | undefined {
    return this.failure;
  }

  reserve(bytes: number): boolean {
    if (this.failure !== undefined || this.reserved + bytes > this.limit) {
      return false;
    }
    this.reserved += bytes;
    return true;
  }

  whenFree(bytes: number, resume: () => void): void {
    if (this.failure !== undefined) {
      return;
    }
    this.waiters.push({ bytes, resume });
    this.wake();
  }

  acknowledge(bytes: number): void {
    if (bytes > this.reserved) {
      return;
    }
    this.reserved -= bytes;
    this.wake();
  }

  fail(error: Error): void {
    this.failure ??= error;
    this.waiters.splice(0);
  }

  private wake(): void {
    for (let next = this.waiters[0]; next !== undefined; next = this.waiters[0]) {
      if (this.failure !== undefined || this.reserved + next.bytes > this.limit) {
        return;
      }
      this.waiters.shift();
      next.resume();
    }
  }
}
