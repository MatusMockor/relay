import { setTimeout as delay } from 'node:timers/promises';
import type { SessionInfo } from '@discordjs/ws';
import { backoffDelay, type BackoffPolicy } from './backoff';
import { never } from './never';

export interface ConnectionGateOptions {
  backoff: BackoffPolicy;
  stopping: AbortSignal;
  onDelay: (delayMs: number) => void;
  beforeNewSession: () => Promise<void>;
}

type Attempt = 'resume' | 'identify';

export class ConnectionGate {
  private session: SessionInfo | null = null;
  private isReconnecting = false;
  private establishedAt: number | null = null;
  private failures: Record<Attempt, number> = { resume: 0, identify: 0 };

  constructor(private readonly options: ConnectionGateOptions) {}

  connectionLost(): void {
    this.isReconnecting = true;
    if (this.wasStable()) {
      this.failures = { resume: 0, identify: 0 };
    }
    this.establishedAt = null;
  }

  connectionEstablished(): void {
    this.isReconnecting = false;
    this.establishedAt = performance.now();
  }

  updateSession(session: SessionInfo | null): void {
    this.session = session;
  }

  async retrieveSession(): Promise<SessionInfo | null> {
    if (this.isReconnecting) {
      await this.waitBeforeReconnect();
    }
    if (this.options.stopping.aborted) {
      return never();
    }
    return this.session;
  }

  private wasStable(): boolean {
    const { stableAfterMs } = this.options.backoff;
    return this.establishedAt !== null && performance.now() - this.establishedAt >= stableAfterMs;
  }

  private async waitBeforeReconnect(): Promise<void> {
    this.isReconnecting = false;
    const attempt: Attempt = this.session === null ? 'identify' : 'resume';
    this.failures[attempt] += 1;
    await this.slowDown(this.failures[attempt]);
    if (attempt === 'identify') {
      await this.options.beforeNewSession();
    }
  }

  private async slowDown(failures: number): Promise<void> {
    if (failures === 1) {
      return;
    }
    const { backoff, onDelay, stopping } = this.options;
    const delayMs = backoffDelay(backoff, failures - 2);
    onDelay(delayMs);
    await delay(delayMs, undefined, { signal: stopping }).catch(() => undefined);
  }
}
