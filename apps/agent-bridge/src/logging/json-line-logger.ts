import type { Writable } from 'node:stream';
import type { Clock } from '@relay/agent-launch';
import type { BridgeLogger, LogFields, LogLevel } from './bridge-logger';

export class JsonLineLogger implements BridgeLogger {
  constructor(
    private readonly output: Writable,
    private readonly clock: Clock,
  ) {}

  info(event: string, fields: LogFields = {}): void {
    this.write('info', event, fields);
  }

  warn(event: string, fields: LogFields = {}): void {
    this.write('warn', event, fields);
  }

  error(event: string, fields: LogFields = {}): void {
    this.write('error', event, fields);
  }

  private write(level: LogLevel, event: string, fields: LogFields): void {
    const line = { time: this.clock.now().toISOString(), level, event, ...fields };
    this.output.write(`${JSON.stringify(line)}\n`);
  }
}
