import { streamHub } from '@relay/local-runtime';
import {
  type AgentWorkEvent,
  agentWorkKeyOf,
  type AgentWorkRef,
  type AgentWorkSourceKind,
} from '@relay/shared/domain';
import type { VisibleGate } from './agent-work-access';
import { OpenRun, type OpenRunDeps } from './open-run';

const MAX_BUFFERED_EVENTS = 5_000;

interface Watched {
  readonly run: OpenRun;
  watchers: number;
}

export interface OpenRunsDeps extends OpenRunDeps {
  readonly gate: VisibleGate;
}

export class OpenRuns {
  private readonly watched = new Map<string, Watched>();
  private readonly stopping = new AbortController();

  constructor(private readonly deps: OpenRunsDeps) {}

  get openCount(): number {
    return this.watched.size;
  }

  shownFrom(ref: AgentWorkRef): string | null {
    return this.watched.get(agentWorkKeyOf(ref))?.run.shownFrom ?? null;
  }

  refresh(ref: AgentWorkRef): void {
    this.watched.get(agentWorkKeyOf(ref))?.run.refresh();
  }

  recheckSignIn(source: AgentWorkSourceKind): void {
    [...this.watched.values()]
      .filter(({ run }) => run.source === source)
      .forEach(({ run }) => {
        run.recheckSignIn();
      });
  }

  async *watch(ref: AgentWorkRef, signal: AbortSignal): AsyncGenerator<AgentWorkEvent> {
    const period = this.deps.gate.visiblePeriod(ref.source);
    await this.deps.gate.assertVisible(ref.source);
    const shown = AbortSignal.any([signal, period, this.stopping.signal]);
    if (shown.aborted) {
      return;
    }
    const { run } = this.join(ref);
    try {
      yield* streamHub(run.events, shown, MAX_BUFFERED_EVENTS, () => run.known);
    } finally {
      this.leave(ref);
    }
  }

  stop(): void {
    this.stopping.abort();
    this.watched.forEach(({ run }) => {
      run.close();
    });
  }

  private join(ref: AgentWorkRef): Watched {
    const key = agentWorkKeyOf(ref);
    const known = this.watched.get(key);
    if (known !== undefined) {
      known.watchers += 1;
      return known;
    }
    const run = new OpenRun(ref, this.deps);
    const opened = { run, watchers: 1 };
    this.watched.set(key, opened);
    void run.keepConnected();
    return opened;
  }

  private leave(ref: AgentWorkRef): void {
    const key = agentWorkKeyOf(ref);
    const left = this.watched.get(key);
    if (left === undefined) {
      return;
    }
    left.watchers -= 1;
    if (left.watchers === 0) {
      this.watched.delete(key);
      left.run.close();
    }
  }
}
