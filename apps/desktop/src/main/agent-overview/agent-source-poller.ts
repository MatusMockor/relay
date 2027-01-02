import type { AgentSource, AgentSourceCollector } from '@relay/agent-overview';
import type { TimerHandle, Timers } from '@relay/local-runtime';
import type { AgentSourceKind, AgentSourceSnapshot } from '@relay/shared/domain';
import { withLastKnownRuns } from './last-known-runs';

export interface AgentSourcePollerDeps {
  readonly source: AgentSource;
  readonly collector: AgentSourceCollector;
  readonly timers: Timers;
  readonly now: () => Date;
  readonly intervalMs: () => number;
  readonly publish: (snapshot: AgentSourceSnapshot) => void;
}

const SIGN_IN_MESSAGE = 'Treba sa znova prihlásiť.';

export class AgentSourcePoller {
  private readonly lifetime = new AbortController();
  private latest: AgentSourceSnapshot | null = null;
  private running: Promise<AgentSourceSnapshot> | null = null;
  private timer: TimerHandle | null = null;

  constructor(private readonly deps: AgentSourcePollerDeps) {}

  get kind(): AgentSourceKind {
    return this.deps.source.kind;
  }

  snapshot(): AgentSourceSnapshot | null {
    return this.latest;
  }

  refresh(): Promise<AgentSourceSnapshot> {
    this.running ??= this.collect().finally(() => {
      this.running = null;
      this.schedule();
    });
    return this.running;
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
  }

  private async collect(): Promise<AgentSourceSnapshot> {
    this.timer?.cancel();
    const reading = await this.deps.collector.collect(this.deps.source, this.lifetime.signal);
    if (this.lifetime.signal.aborted) {
      return reading;
    }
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
    this.timer = this.deps.timers.after(this.deps.intervalMs(), () => {
      void this.refresh();
    });
  }
}
