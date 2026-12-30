import { systemClock } from '@relay/discord-bridge';
import { runCli } from '../../src/cli/run-cli';

const exitCode = await runCli(['start'], {
  env: process.env,
  stdin: process.stdin,
  stdout: process.stdout,
  stderr: process.stderr,
  signals: process,
  clock: systemClock,
  discordApiUrl: process.env['FAKE_DISCORD_API_URL'] ?? 'http://127.0.0.1:1/api',
});

process.exit(exitCode);
