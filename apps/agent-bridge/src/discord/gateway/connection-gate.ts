import { setTimeout as delay } from 'node:timers/promises';
import type { SessionInfo } from '@discordjs/ws';
import { backoffDelay, type BackoffPolicy } from './backoff';

const never = <Value>(): Promise<Value> => new Promise(() => undefined);

export class ConnectionGate {
  private session: SessionInfo | null = null;
  private isReconnecting = false;
  private failures = 0;

  constructor(
    private readonly backoff: BackoffPolicy,
    private readonly stopping: AbortSignal,
    private readonly onDelay: (delayMs: number) => void,
  ) {}

  connectionLost(): void {
    this.isReconnecting = true;
  }

  connectionEstablished(): void {
    this.isReconnecting = false;
    this.failures = 0;
  }

  updateSession(session: SessionInfo | null): void {
    this.session = session;
  }

  async retrieveSession(): Promise<SessionInfo | null> {
    if (this.isReconnecting) {
      await this.waitBeforeReconnect();
    }
    if (this.stopping.aborted) {
      return never();
    }
    return this.session;
  }

  private async waitBeforeReconnect(): Promise<void> {
    this.isReconnecting = false;
    this.failures += 1;
    if (this.failures === 1) {
      return;
    }
    const delayMs = backoffDelay(this.backoff, this.failures - 2);
    this.onDelay(delayMs);
    await delay(delayMs, undefined, { signal: this.stopping }).catch(() => undefined);
  }
}
