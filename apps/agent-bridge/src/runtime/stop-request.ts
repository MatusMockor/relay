import type { EventEmitter } from 'node:events';

export interface StopCause {
  readonly reason: string;
  readonly isFatal: boolean;
}

const STOP_SIGNALS = ['SIGINT', 'SIGTERM'] as const;

export class StopRequest {
  readonly requested: Promise<StopCause>;
  private resolve: (cause: StopCause) => void = () => undefined;
  private readonly release: () => void;

  constructor(signals: EventEmitter) {
    this.requested = new Promise((resolve) => {
      this.resolve = resolve;
    });
    const onSignal = (signal: string): void => {
      this.release();
      this.stop({ reason: signal, isFatal: false });
    };
    this.release = () => {
      for (const signal of STOP_SIGNALS) {
        signals.off(signal, onSignal);
      }
    };
    for (const signal of STOP_SIGNALS) {
      signals.on(signal, onSignal);
    }
  }

  stop(cause: StopCause): void {
    this.resolve(cause);
  }

  dispose(): void {
    this.release();
  }
}
