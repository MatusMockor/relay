import type { EventEmitter } from 'node:events';
import type { Writable } from 'node:stream';
import type { Clock } from '@relay/agent-launch';
import type { SecretInput } from './read-secret';

export interface CliContext {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdin: SecretInput;
  readonly stdout: Writable;
  readonly stderr: Writable;
  readonly signals: EventEmitter;
  readonly clock: Clock;
  readonly discordApiUrl?: string;
}

export const ExitCode = {
  ok: 0,
  failed: 1,
  configuration: 78,
  cancelled: 130,
} as const;
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

export type CommandHandler = (context: CliContext) => Promise<ExitCode>;

export const printLine = (output: Writable, text: string): void => {
  output.write(`${text}\n`);
};
