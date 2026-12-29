import { EventEmitter } from 'node:events';
import { systemClock } from '../runtime/system-clock';
import { runService } from './run-service';

process.umask(0o077);
process.stdout.on('error', () => undefined);

const stops = new EventEmitter();
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => stops.emit(signal, signal));
}

const exitCode = await runService({
  input: process.stdin,
  output: process.stdout,
  stops,
  clock: systemClock,
});

process.stdout.write('', () => {
  process.exit(exitCode);
});
