import type { AgentWorkSource, SourceWorkEvent } from '@relay/agent-overview';
import { ForbiddenError, type Logger } from '@relay/engine';
import { EventHub, type Timers } from '@relay/local-runtime';
import {
  type AgentWorkDetail,
  type AgentWorkEvent,
  type AgentWorkProblem,
  type AgentWorkRef,
  withAgentWorkEntry,
} from '@relay/shared/domain';
import type { AgentWorkAccess } from './agent-work-access';
import { isLasting, isUnexpected, problemOf } from './agent-work-failures';
import type { ListedRuns } from './listed-runs';
import { ReconnectDelays } from './reconnect-delays';
import { markDetail } from './source-mark';
import { untilAborted, WorkInterruptedError } from './until-aborted';
import { waitFor } from './wait-for';

export interface OpenRunDeps {
  readonly access: AgentWorkAccess;
  readonly timers: Timers;
  readonly now: () => Date;
  readonly logger: Logger;
  readonly listed: Pick<ListedRuns, 'follow' | 'leave'>;
}

type Pause = 'none' | 'delay' | 'untilRenewed';

export class OpenRun {
  readonly events = new EventHub<AgentWorkEvent>();
  private readonly closing = new AbortController();
  private readonly delays: ReconnectDelays;
  private detail: AgentWorkDetail | null = null;
  private problem: AgentWorkProblem | null = null;
  private renewal = new AbortController();

  constructor(
    private readonly ref: AgentWorkRef,
    private readonly deps: OpenRunDeps,
  ) {
    this.delays = new ReconnectDelays(deps.now);
  }

  get source(): AgentWorkRef['source'] {
    return this.ref.source;
  }

  get known(): AgentWorkEvent[] {
    return [
      ...(this.detail === null ? [] : [{ type: 'detail' as const, detail: this.detail }]),
      ...(this.problem === null ? [] : [{ type: 'problem' as const, problem: this.problem }]),
    ];
  }

  recheckSignIn(): void {
    if (this.problem?.code !== 'signInRequired') {
      this.refresh();
    }
  }

  refresh(): void {
    const ended = this.renewal;
    this.renewal = new AbortController();
    ended.abort();
  }

  async keepConnected(): Promise<void> {
    while (!this.closing.signal.aborted) {
      const lifetime = this.deps.access.lifetime(this.ref.source);
      const current = AbortSignal.any([lifetime, this.renewal.signal]);
      const pause = await this.connect(this.renewal.signal);
      await this.rest(pause, current);
    }
  }

  close(): void {
    this.closing.abort();
    this.deps.listed.leave(this.ref);
  }

  private async connect(renewal: AbortSignal): Promise<Pause> {
    const attempt = new AbortController();
    try {
      const { source, signal, identity } = await this.deps.access.enter(this.ref.source);
      const live = AbortSignal.any([signal, renewal, this.closing.signal, attempt.signal]);
      this.delays.connected();
      await untilAborted(live, () => this.listen(source, identity, live));
      return this.problem === null || this.problem.code === 'offline' ? 'delay' : 'untilRenewed';
    } catch (error) {
      return this.failed(error);
    } finally {
      attempt.abort();
    }
  }

  private listen(source: AgentWorkSource, identity: string, live: AbortSignal): Promise<void> {
    return source.watch(
      this.ref,
      (event) => {
        if (!live.aborted) {
          this.receive(event, identity);
        }
      },
      live,
    );
  }

  private failed(error: unknown): Pause {
    if (error instanceof WorkInterruptedError || this.closing.signal.aborted) {
      return 'none';
    }
    if (error instanceof ForbiddenError) {
      this.close();
      return 'none';
    }
    if (isUnexpected(error)) {
      const { source } = this.ref;
      this.deps.logger.warn('Agent work connection failed unexpectedly', { source, error });
    }
    this.report(problemOf(error));
    return isLasting(error) ? 'untilRenewed' : 'delay';
  }

  private async rest(pause: Pause, current: AbortSignal): Promise<void> {
    if (pause === 'none' || current.aborted) {
      this.delays.reset();
      return;
    }
    const wake = AbortSignal.any([current, this.closing.signal]);
    await waitFor(wake, pause === 'delay' ? this.delays.next() : null, this.deps.timers);
  }

  private receive(event: SourceWorkEvent, identity: string): void {
    if (event.type === 'problem') {
      this.report(event.problem);
      return;
    }
    this.recover();
    if (event.type === 'recovered') {
      return;
    }
    const shown =
      event.type === 'detail' ? { ...event, detail: markDetail(identity, event.detail) } : event;
    this.detail = this.changed(shown);
    this.events.publish(shown);
    if (shown.type === 'detail') {
      this.deps.listed.follow(shown.detail);
    }
  }

  private changed(event: Extract<AgentWorkEvent, { type: 'detail' | 'entry' }>) {
    if (event.type === 'detail') {
      return event.detail;
    }
    return this.detail === null
      ? null
      : { ...this.detail, entries: withAgentWorkEntry(this.detail.entries, event.entry) };
  }

  private report(problem: AgentWorkProblem): void {
    if (this.problem?.code === problem.code && this.problem.message === problem.message) {
      return;
    }
    this.problem = problem;
    this.events.publish({ type: 'problem', problem });
    if (problem.code === 'signInRequired') {
      this.deps.access.refuseSignIn(this.ref.source);
    }
  }

  private recover(): void {
    if (this.problem === null) {
      return;
    }
    this.problem = null;
    this.events.publish({ type: 'recovered' });
  }
}
