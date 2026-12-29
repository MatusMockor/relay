import { isDeepStrictEqual } from 'node:util';
import {
  CLOSE_GRACE_MS,
  ConfigurationError,
  HANDSHAKE_GRACE_MS,
  STOP_GRACE_MS,
} from '@relay/discord-bridge';
import type { Logger } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import type { ServiceSupervisor, StartCommand } from '../process/service-supervisor';
import { Turns } from '../process/turns';
import type { ServicePlanner } from './service-plan';

const FINISH_WORK_MS = HANDSHAKE_GRACE_MS + CLOSE_GRACE_MS + STOP_GRACE_MS;
const QUIT_MS = 5_000;
const UNREADABLE = 'Službu sa nepodarilo pripraviť na spustenie.';

export interface ServiceControlDeps {
  readonly planner: ServicePlanner;
  readonly supervisor: ServiceSupervisor;
  readonly deviceSettings: Pick<DeviceSettingsStore, 'onChange'>;
  readonly logger: Logger;
}

export class ServiceControl {
  private running: StartCommand['settings'] | null = null;
  private transition: Promise<void> = Promise.resolve();
  private stopListening: (() => void) | null = null;
  private readonly turns = new Turns();
  private isClosed = false;

  constructor(private readonly deps: ServiceControlDeps) {}

  start(): Promise<void> {
    this.stopListening = this.deps.deviceSettings.onChange(() => {
      void this.apply();
    });
    return this.apply();
  }

  apply(): Promise<void> {
    return this.enqueue((turn) => this.follow(turn));
  }

  restart(): Promise<void> {
    return this.enqueue((turn) => {
      this.running = null;
      return this.follow(turn);
    });
  }

  async close(): Promise<void> {
    this.isClosed = true;
    this.stopListening?.();
    await this.deps.supervisor.close(QUIT_MS);
    await this.transition;
  }

  private async follow(turn: number): Promise<void> {
    const { supervisor } = this.deps;
    const command = await this.wanted();
    if (command === null) {
      this.running = null;
      await supervisor.stop(FINISH_WORK_MS);
      return;
    }
    if (isDeepStrictEqual(command.settings, this.running)) {
      supervisor.replaceSession(command.t3Session);
      return;
    }
    this.running = null;
    await supervisor.stop(FINISH_WORK_MS);
    await this.launch(turn);
  }

  private async launch(turn: number): Promise<void> {
    const command = await this.wanted();
    if (command === null || !this.turns.isLatest(turn) || this.isClosed) {
      return;
    }
    this.running = command.settings;
    await this.deps.supervisor.start(command, FINISH_WORK_MS);
  }

  private async wanted(): Promise<StartCommand | null> {
    const { planner } = this.deps;
    return (await planner.isWanted()) ? planner.startCommand() : null;
  }

  private enqueue(work: (turn: number) => Promise<void>): Promise<void> {
    const turn = this.turns.next();
    this.transition = this.transition.then(async () => {
      if (this.isClosed) {
        return;
      }
      await work(turn).catch((error: unknown) => this.fail(error));
    });
    return this.transition;
  }

  private async fail(error: unknown): Promise<void> {
    this.running = null;
    if (!(error instanceof ConfigurationError)) {
      this.deps.logger.error('Discord service could not change its state', { error });
    }
    await this.deps.supervisor.fail(
      error instanceof ConfigurationError ? error.message : UNREADABLE,
      FINISH_WORK_MS,
    );
  }
}
