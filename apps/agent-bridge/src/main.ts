import { runCli } from './cli/run-cli';
import { systemClock } from './runtime/system-clock';

process.umask(0o077);

process.exitCode = await runCli(process.argv.slice(2), {
  env: process.env,
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
  signals: process,
  clock: systemClock,
});
