import type { Writable } from 'node:stream';
import type { Clock } from '@relay/agent-launch';
import type { BridgeLog, BridgeLogEvent } from './bridge-log';

type LogLevel = 'info' | 'warn' | 'error';

const LEVELS: Readonly<Partial<Record<BridgeLogEvent['event'], LogLevel>>> = {
  'gateway-closed': 'warn',
  'gateway-socket-error': 'warn',
  'gateway-retry': 'warn',
  'gateway-fatal': 'error',
  'work-abandoned': 'error',
  'interaction-refused': 'warn',
  'interaction-malformed': 'warn',
  'interaction-failed': 'error',
  'directory-failed': 'warn',
  'launch-failed': 'warn',
  'launch-crashed': 'error',
  'launch-result-undelivered': 'error',
  'persistence-failed': 'error',
  't3-session-unreadable': 'error',
};

export class JsonLineLog implements BridgeLog {
  constructor(
    private readonly output: Writable,
    private readonly clock: Clock,
  ) {}

  write({ event, ...fields }: BridgeLogEvent): void {
    const time = this.clock.now().toISOString();
    const line = { time, level: LEVELS[event] ?? 'info', event, ...fields };
    this.output.write(`${JSON.stringify(line)}\n`);
  }
}
