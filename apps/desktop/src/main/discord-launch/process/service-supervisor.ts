import type { ServiceCommand, ServiceReport } from '@relay/discord-bridge';
import { EventHub, type TimerHandle } from '@relay/local-runtime';
import {
  DEFAULT_RESTART_POLICY,
  type EndReason,
  endReasonOf,
  type RestartPolicy,
  restartDelay,
  settledReason,
} from './restart-policy';
import { loggedFields } from './service-log';
import { UNEXPECTED_END } from './service-problem';
import type { RunningService, ServiceExitStatus } from './service-process';
import type { ServiceSupervisorDeps } from './service-supervisor-deps';
import { afterReport, failed, inPhase, OFF, type ServiceStatus } from './service-status';
import { Turns } from './turns';

export type StartCommand = Extract<ServiceCommand, { type: 'start' }>;

export class ServiceSupervisor {
  readonly changes = new EventHub<ServiceStatus>();
  private readonly policy: RestartPolicy;
  private current: ServiceStatus = OFF;
  private command: StartCommand | null = null;
  private service: RunningService | null = null;
  private restart: TimerHandle | null = null;
  private endReason: EndReason = 'crashed';
  private startedAt = 0;
  private failures = 0;
  private readonly turns = new Turns();
  private isClosed = false;

  constructor(private readonly deps: ServiceSupervisorDeps) {
    this.policy = deps.policy ?? DEFAULT_RESTART_POLICY;
  }

  get status(): ServiceStatus {
    return this.current;
  }

  get pid(): number | null {
    return this.service?.pid ?? null;
  }

  async start(command: StartCommand, stopGraceMs: number): Promise<void> {
    const turn = this.turns.next();
    if (this.service !== null) {
      await this.halt(stopGraceMs);
    }
    if (this.isClosed || !this.turns.isLatest(turn)) {
      return;
    }
    this.cancelRestart();
    this.command = command;
    this.failures = 0;
    this.current = OFF;
    this.launch(command);
  }

  replaceSession(t3Session: StartCommand['t3Session']): void {
    if (this.command === null) {
      return;
    }
    this.command = { ...this.command, t3Session };
    this.service?.send({ type: 't3-session', t3Session });
  }

  async stop(graceMs: number): Promise<void> {
    this.turns.next();
    await this.halt(graceMs);
  }

  async fail(message: string, graceMs: number): Promise<void> {
    await this.stop(graceMs);
    this.show(failed(this.current, { now: this.deps.clock.now(), message }));
  }

  async close(graceMs: number): Promise<void> {
    this.isClosed = true;
    await this.stop(graceMs);
  }

  private async halt(graceMs: number): Promise<void> {
    this.command = null;
    this.cancelRestart();
    if (this.service !== null) {
      this.show(inPhase(this.current, 'stopping'));
      await this.service.stop(graceMs);
    }
    this.show(inPhase(this.current, 'off'));
  }

  private cancelRestart(): void {
    this.restart?.cancel();
    this.restart = null;
  }

  private launch(command: StartCommand): void {
    this.endReason = 'crashed';
    this.startedAt = this.now();
    this.show(inPhase(this.current, 'connecting'));
    this.service = this.deps.spawner.spawn({
      report: (report) => {
        this.receive(report);
      },
      exited: (status) => {
        this.ended(status);
      },
    });
    this.service.send(command);
  }

  private receive(report: ServiceReport): void {
    this.deps.logger.info('Discord service reported', loggedFields(report));
    this.endReason = endReasonOf(report) ?? this.endReason;
    if (this.command !== null) {
      this.show(afterReport(this.current, report, this.deps.clock.now()));
    }
  }

  private ended(status: ServiceExitStatus): void {
    this.service = null;
    const { command, endReason, policy } = this;
    if (command === null) {
      return;
    }
    this.deps.logger.warn('Discord service ended', { ...status, endReason });
    const wasStable = this.now() - this.startedAt >= policy.stableAfterMs;
    this.failures = wasStable ? 1 : this.failures + 1;
    const delayMs = restartDelay(policy, settledReason(endReason, status.code), this.failures);
    const message = endReason === 'crashed' ? UNEXPECTED_END : null;
    this.show(failed(this.current, { now: this.deps.clock.now(), delayMs, message }));
    if (delayMs === null) {
      return;
    }
    this.restart = this.deps.timers.after(delayMs, () => {
      this.launch(this.command ?? command);
    });
  }

  private show(status: ServiceStatus): void {
    this.current = status;
    this.changes.publish(status);
  }

  private now(): number {
    return this.deps.clock.now().getTime();
  }
}
