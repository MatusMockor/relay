import type { AgentWorkSource } from '@relay/agent-overview';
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
import { ReconnectDelays } from './reconnect-delays';
import { untilAborted, WorkInterruptedError } from './until-aborted';
import { waitFor } from './wait-for';

export interface OpenRunDeps {
  readonly access: AgentWorkAccess;
  readonly timers: Timers;
  readonly now: () => Date;
  readonly logger: Logger;
}

type Pause = 'none' | 'delay' | 'untilRenewed';

export class OpenRun {
  readonly events = new EventHub<AgentWorkEvent>();
  private readonly closing = new AbortController();
  private readonly delays: ReconnectDelays;
  private detail: AgentWorkDetail | null = null;
  private problem: AgentWorkProblem | null = null;

  constructor(
    private readonly ref: AgentWorkRef,
    private readonly deps: OpenRunDeps,
  ) {
    this.delays = new ReconnectDelays(deps.now);
  }

  get known(): AgentWorkEvent[] {
    return [
      ...(this.detail === null ? [] : [{ type: 'detail' as const, detail: this.detail }]),
      ...(this.problem === null ? [] : [{ type: 'problem' as const, problem: this.problem }]),
    ];
  }

  async keepConnected(): Promise<void> {
    while (!this.closing.signal.aborted) {
      const lifetime = this.deps.access.lifetime(this.ref.source);
      const pause = await this.connect();
      await this.rest(pause, lifetime);
    }
  }

  close(): void {
    this.closing.abort();
  }

  private async connect(): Promise<Pause> {
    const attempt = new AbortController();
    try {
      const { source, signal } = await this.deps.access.enter(this.ref.source);
      const live = AbortSignal.any([signal, this.closing.signal, attempt.signal]);
      this.delays.connected();
      await untilAborted(live, () => this.listen(source, live));
      return this.problem === null || this.problem.code === 'offline' ? 'delay' : 'untilRenewed';
    } catch (error) {
      return this.failed(error);
    } finally {
      attempt.abort();
    }
  }

  private listen(source: AgentWorkSource, live: AbortSignal): Promise<void> {
    return source.watch(
      this.ref,
      (event) => {
        if (!live.aborted) {
          this.receive(event);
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

  private async rest(pause: Pause, lifetime: AbortSignal): Promise<void> {
    if (pause === 'none' || lifetime.aborted) {
      this.delays.reset();
      return;
    }
    const wake = AbortSignal.any([lifetime, this.closing.signal]);
    await waitFor(wake, pause === 'delay' ? this.delays.next() : null, this.deps.timers);
  }

  private receive(event: AgentWorkEvent): void {
    if (event.type === 'problem') {
      this.report(event.problem);
      return;
    }
    this.recover();
    if (event.type === 'recovered') {
      return;
    }
    this.detail = this.changed(event);
    this.events.publish(event);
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
  }

  private recover(): void {
    if (this.problem === null) {
      return;
    }
    this.problem = null;
    this.events.publish({ type: 'recovered' });
  }
}
