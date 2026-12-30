import type { AgentSource, AgentSourceCollector } from '@relay/agent-overview';
import type { TimerHandle, Timers } from '@relay/local-runtime';
import type { AgentSourceSnapshot } from '@relay/shared/domain';

export interface AgentSourcePollerDeps {
  readonly source: AgentSource;
  readonly collector: AgentSourceCollector;
  readonly timers: Timers;
  readonly intervalMs: () => number;
  readonly publish: (snapshot: AgentSourceSnapshot) => void;
}

export class AgentSourcePoller {
  private readonly lifetime = new AbortController();
  private latest: AgentSourceSnapshot | null = null;
  private running: Promise<AgentSourceSnapshot> | null = null;
  private timer: TimerHandle | null = null;

  constructor(private readonly deps: AgentSourcePollerDeps) {}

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
    const snapshot = await this.deps.collector.collect(this.deps.source, this.lifetime.signal);
    if (this.lifetime.signal.aborted) {
      return snapshot;
    }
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
