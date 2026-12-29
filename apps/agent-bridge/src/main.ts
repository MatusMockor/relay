import { systemClock } from '@relay/discord-bridge';
import { runCli } from './cli/run-cli';

process.umask(0o077);

const exitCode = await runCli(process.argv.slice(2), {
  env: process.env,
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
  signals: process,
  clock: systemClock,
});

process.exit(exitCode);
