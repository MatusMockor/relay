import type { LogContext, Logger } from '@relay/engine';

export interface LogRecord {
  readonly level: 'debug' | 'info' | 'warn' | 'error';
  readonly message: string;
  readonly context: LogContext;
}

export class MemoryLogSink {
  readonly records: LogRecord[] = [];

  write(record: LogRecord): void {
    this.records.push(record);
  }

  messages(): string[] {
    return this.records.map((record) => record.message);
  }
}

class MemoryLogger implements Logger {
  constructor(
    private readonly sink: MemoryLogSink,
    private readonly bindings: LogContext = {},
  ) {}

  debug(message: string, context?: LogContext): void {
    this.sink.write({ level: 'debug', message, context: { ...this.bindings, ...context } });
  }

  info(message: string, context?: LogContext): void {
    this.sink.write({ level: 'info', message, context: { ...this.bindings, ...context } });
  }

  warn(message: string, context?: LogContext): void {
    this.sink.write({ level: 'warn', message, context: { ...this.bindings, ...context } });
  }

  error(message: string, context?: LogContext): void {
    this.sink.write({ level: 'error', message, context: { ...this.bindings, ...context } });
  }

  child(bindings: LogContext): Logger {
    return new MemoryLogger(this.sink, { ...this.bindings, ...bindings });
  }
}

export const createTestLogger = (sink = new MemoryLogSink()) => ({
  sink,
  logger: new MemoryLogger(sink),
});
