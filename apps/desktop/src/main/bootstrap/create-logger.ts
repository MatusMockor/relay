import type { Logger } from '@relay/engine';
import { consoleLogSink } from '../infra/console-log-sink';
import { FileLogSink } from '../infra/file-log-sink';
import { type LogSink, StructuredLogger, systemClock } from '@relay/local-runtime';

export const createMainLogger = (logFile: string, isPackaged: boolean): Logger => {
  const sinks: LogSink[] = [new FileLogSink(logFile)];
  if (!isPackaged) {
    sinks.push(consoleLogSink);
  }
  return new StructuredLogger(sinks, systemClock, isPackaged ? 'info' : 'debug');
};
