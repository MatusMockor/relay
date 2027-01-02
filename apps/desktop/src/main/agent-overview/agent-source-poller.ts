import type { AgentSource, AgentSourceCollector } from '@relay/agent-overview';
import type { TimerHandle, Timers } from '@relay/local-runtime';
import type { AgentSourceKind, AgentSourceSnapshot } from '@relay/shared/domain';
import { withLastKnownRuns } from './last-known-runs';
import { type NextReading, nextReading } from './refresh-pace';

export interface AgentSourcePollerDeps {
  readonly source: AgentSource;
  readonly collector: AgentSourceCollector;
  readonly timers: Timers;
  readonly now: () => Date;
  readonly isVisible: () => boolean;
  readonly publish: (snapshot: AgentSourceSnapshot) => void;
}

const SIGN_IN_MESSAGE = 'Treba sa znova prihlásiť.';

export class AgentSourcePoller {
  private readonly lifetime = new AbortController();
  private latest: AgentSourceSnapshot | null = null;
  private running: Promise<AgentSourceSnapshot> | null = null;
  private timer: TimerHandle | null = null;
  private failures = 0;
  private fullReadAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly deps: AgentSourcePollerDeps) {}

  get kind(): AgentSourceKind {
    return this.deps.source.kind;
  }

  snapshot(): AgentSourceSnapshot | null {
    return this.latest;
  }

  refresh(): Promise<AgentSourceSnapshot> {
    return this.run(() => this.collect());
  }

  async refreshAgain(): Promise<AgentSourceSnapshot> {
    await this.running;
    return this.refresh();
  }

  refuseSignIn(): void {
    if (this.lifetime.signal.aborted || this.latest?.status === 'signInRequired') {
      return;
    }
    this.accept({
      source: this.kind,
      status: 'signInRequired',
      detail: SIGN_IN_MESSAGE,
      runs: [],
      limited: false,
      checkedAt: this.deps.now().toISOString(),
    });
    void this.refreshAgain();
  }

  reschedule(): void {
    if (this.running === null) {
      this.schedule();
    }
  }

  stop(): void {
    this.lifetime.abort();
    this.timer?.cancel();
    this.deps.source.release?.();
  }

  private run(work: () => Promise<AgentSourceSnapshot>): Promise<AgentSourceSnapshot> {
    this.running ??= work().finally(() => {
      this.running = null;
      this.schedule();
    });
    return this.running;
  }

  private async collectActive(): Promise<AgentSourceSnapshot> {
    const { source, collector } = this.deps;
    const read = (signal: AbortSignal) => source.readActive?.(signal) ?? source.read(signal);
    const reading = await collector.collect({ kind: source.kind, read }, this.lifetime.signal);
    if (this.lifetime.signal.aborted) {
      return reading;
    }
    return reading.status === 'ok' ? this.accept(reading) : this.collect();
  }

  private async collect(): Promise<AgentSourceSnapshot> {
    this.timer?.cancel();
    const reading = await this.deps.collector.collect(this.deps.source, this.lifetime.signal);
    if (this.lifetime.signal.aborted) {
      return reading;
    }
    this.fullReadAt = this.deps.now().getTime();
    this.failures = reading.status === 'ok' ? 0 : this.failures + 1;
    return this.accept(reading);
  }

  private accept(reading: AgentSourceSnapshot): AgentSourceSnapshot {
    const snapshot = withLastKnownRuns(this.latest, reading);
    this.latest = snapshot;
    this.deps.publish(snapshot);
    return snapshot;
  }

  private schedule(): void {
    this.timer?.cancel();
    if (this.lifetime.signal.aborted) {
      return;
    }
    const next = this.next();
    if (!next.keepsConnection) {
      this.deps.source.release?.();
    }
    this.timer = this.deps.timers.after(next.delayMs, () => {
      void (next.kind === 'full' ? this.refresh() : this.run(() => this.collectActive()));
    });
  }

  private next(): NextReading {
    return nextReading({
      isVisible: this.deps.isVisible(),
      canReadActive: this.deps.source.readActive !== undefined,
      failures: this.failures,
      sinceFullReadMs: this.deps.now().getTime() - this.fullReadAt,
      latest: this.latest,
    });
  }
}
