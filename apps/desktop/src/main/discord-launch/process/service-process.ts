import { type ChildProcessByStdio, spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import {
  decodeServiceReport,
  encodeServiceCommand,
  type ServiceCommand,
  type ServiceReport,
} from '@relay/discord-bridge';
import type { Timers } from '@relay/local-runtime';
import {
  type ProcessEnvironment,
  type ServiceCommandLine,
  serviceEnvironment,
} from './service-command-line';

export interface ServiceExitStatus {
  readonly code: number | null;
  readonly signal: string | null;
}

export interface ServiceListener {
  report(report: ServiceReport): void;
  exited(status: ServiceExitStatus): void;
}

export interface RunningService {
  readonly pid: number | null;
  send(command: ServiceCommand): void;
  stop(graceMs: number): Promise<void>;
}

export interface ServiceSpawner {
  spawn(listener: ServiceListener): RunningService;
}

type ServiceChild = ChildProcessByStdio<Writable, Readable, null>;

class ServiceProcess implements RunningService {
  private readonly ended: Promise<void>;
  private hasEnded = false;
  private isStopping = false;

  constructor(
    private readonly child: ServiceChild,
    private readonly timers: Timers,
    listener: ServiceListener,
  ) {
    child.stdin.on('error', () => undefined);
    const reports = createInterface({ input: child.stdout, crlfDelay: Infinity });
    reports.on('line', (line) => {
      const report = decodeServiceReport(line);
      if (report !== null) {
        listener.report(report);
      }
    });
    this.ended = new Promise((resolve) => {
      const finish = (status: ServiceExitStatus): void => {
        if (this.hasEnded) {
          return;
        }
        this.hasEnded = true;
        listener.exited(status);
        resolve();
      };
      child.on('error', () => {
        if (child.pid === undefined) {
          finish({ code: null, signal: null });
        }
      });
      child.on('close', (code, signal) => {
        finish({ code, signal });
      });
    });
  }

  get pid(): number | null {
    return this.child.pid ?? null;
  }

  send(command: ServiceCommand): void {
    if (this.hasEnded || this.isStopping) {
      return;
    }
    this.child.stdin.write(encodeServiceCommand(command));
  }

  async stop(graceMs: number): Promise<void> {
    if (this.hasEnded) {
      return;
    }
    this.askToStop();
    const kill = this.timers.after(graceMs, () => {
      this.child.kill('SIGKILL');
    });
    await this.ended;
    kill.cancel();
  }

  private askToStop(): void {
    if (this.isStopping) {
      return;
    }
    this.isStopping = true;
    this.child.stdin.end();
    this.child.kill('SIGTERM');
  }
}

export interface NodeServiceSpawnerOptions {
  readonly commandLine: ServiceCommandLine;
  readonly env: ProcessEnvironment;
  readonly timers: Timers;
}

export class NodeServiceSpawner implements ServiceSpawner {
  constructor(private readonly options: NodeServiceSpawnerOptions) {}

  spawn(listener: ServiceListener): RunningService {
    const { commandLine, env, timers } = this.options;
    const child = spawn(commandLine.command, commandLine.args, {
      env: serviceEnvironment(env, commandLine),
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    return new ServiceProcess(child, timers, listener);
  }
}
