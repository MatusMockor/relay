import { type LogRecord, type LogSink, StructuredLogger, systemClock } from '@relay/local-runtime';

export class MemoryLogSink implements LogSink {
  readonly records: LogRecord[] = [];

  write(record: LogRecord): void {
    this.records.push(record);
  }

  messages(): string[] {
    return this.records.map((record) => record.message);
  }
}

export const createTestLogger = (sink = new MemoryLogSink()) => ({
  sink,
  logger: new StructuredLogger([sink], systemClock, 'debug'),
});
