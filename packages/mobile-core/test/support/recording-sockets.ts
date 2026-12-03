import type { CoreSockets } from '../../src/rn/connect-core';

export class RecordingSockets implements CoreSockets {
  readonly received: unknown[] = [];
  closed = 0;

  receive(message: unknown): void {
    this.received.push(message);
  }

  closeAll(): void {
    this.closed += 1;
  }
}
