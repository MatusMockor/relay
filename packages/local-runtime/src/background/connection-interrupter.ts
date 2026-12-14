import type { Logger } from '@relay/engine';
import type { BackgroundWorker } from './background-worker';

export class ConnectionInterrupter implements BackgroundWorker {
  readonly name = 'connection-interrupter';
  private paused = false;

  constructor(
    private readonly interrupt: () => number,
    private readonly logger: Logger,
  ) {}

  start(): Promise<void> {
    if (this.paused) {
      this.paused = false;
      this.interruptOpen();
    }
    return Promise.resolve();
  }

  stop(): Promise<void> {
    this.paused = true;
    this.interruptOpen();
    return Promise.resolve();
  }

  private interruptOpen(): void {
    const interrupted = this.interrupt();
    if (interrupted === 0) {
      return;
    }
    this.logger.info('Interrupted open mail connections', { interrupted });
  }
}
