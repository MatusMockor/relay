export type Delivery = () => Promise<void> | void;

const DEFAULT_CAPACITY = 1000;

export class DeliveryQueue {
  private pending: Delivery[] = [];
  private draining = false;

  constructor(
    private readonly onGap: () => void,
    private readonly capacity: number = DEFAULT_CAPACITY,
  ) {}

  push(delivery: Delivery): void {
    if (this.pending.length >= this.capacity) {
      this.pending = [this.onGap];
      return;
    }
    this.pending.push(delivery);
    void this.drain();
  }

  clear(): void {
    this.pending = [];
  }

  private async drain(): Promise<void> {
    if (this.draining) {
      return;
    }
    this.draining = true;
    for (let next = this.pending.shift(); next !== undefined; next = this.pending.shift()) {
      await this.deliver(next);
    }
    this.draining = false;
  }

  private async deliver(delivery: Delivery): Promise<void> {
    try {
      await delivery();
    } catch {
      this.onGap();
    }
  }
}
