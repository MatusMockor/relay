import type { EventEmitter } from 'node:events';
import { createInterface } from 'node:readline';
import type { Readable } from 'node:stream';
import { MemoryT3SessionStore } from './memory-t3-session-store';
import { type ServiceSettings, decodeServiceCommand } from './service-command';

export interface StartedService {
  readonly settings: ServiceSettings;
  readonly t3Sessions: MemoryT3SessionStore;
}

export const PARENT_GONE = 'parent-gone';

export class ServiceInput {
  readonly started: Promise<StartedService | null>;
  private hasEnded = false;
  private resolve: (started: StartedService | null) => void = () => undefined;
  private t3Sessions: MemoryT3SessionStore | null = null;

  constructor(
    input: Readable,
    private readonly stops: EventEmitter,
  ) {
    this.started = new Promise((resolve) => {
      this.resolve = resolve;
    });
    const lines = createInterface({ input, crlfDelay: Infinity });
    lines.on('line', (line) => {
      this.receive(line);
    });
    lines.on('close', () => {
      this.hasEnded = true;
      this.resolve(null);
      this.stops.emit('SIGTERM', PARENT_GONE);
    });
  }

  get isParentGone(): boolean {
    return this.hasEnded;
  }

  private receive(line: string): void {
    const command = decodeServiceCommand(line);
    if (command === null) {
      return;
    }
    if (command.type === 't3-session') {
      this.t3Sessions?.replace(command.t3Session);
      return;
    }
    if (this.t3Sessions !== null) {
      return;
    }
    this.t3Sessions = new MemoryT3SessionStore(command.t3Session);
    this.resolve({ settings: command.settings, t3Sessions: this.t3Sessions });
  }
}
