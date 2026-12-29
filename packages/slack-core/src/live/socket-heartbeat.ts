import type { WebSocket } from 'ws';

export interface HeartbeatOptions {
  readonly intervalMs: number;
  readonly now: () => number;
}

const SLEEP_FACTOR = 3;

export class SocketHeartbeat {
  private readonly timer: NodeJS.Timeout;
  private lastTickAt: number;
  private lastSeenAt: number;
  private pingedAt: number | null = null;

  constructor(
    private readonly socket: WebSocket,
    private readonly options: HeartbeatOptions,
  ) {
    this.lastTickAt = options.now();
    this.lastSeenAt = this.lastTickAt;
    for (const event of ['message', 'ping', 'pong'] as const) {
      socket.on(event, this.seen);
    }
    this.timer = setInterval(this.tick, options.intervalMs);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  private readonly seen = (): void => {
    this.lastSeenAt = this.options.now();
    this.pingedAt = null;
  };

  private readonly tick = (): void => {
    const now = this.options.now();
    const slept = now - this.lastTickAt > this.options.intervalMs * SLEEP_FACTOR;
    const unanswered = this.pingedAt !== null && this.lastSeenAt <= this.pingedAt;
    this.lastTickAt = now;
    if (slept || unanswered) {
      this.stop();
      this.socket.terminate();
      return;
    }
    this.pingedAt = now;
    this.socket.ping();
  };
}
