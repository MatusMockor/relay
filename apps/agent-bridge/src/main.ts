import { BRIDGE_USAGE, parseCommand } from './cli/command';

const command = parseCommand(process.argv.slice(2));

if (command === null) {
  console.error(BRIDGE_USAGE);
  process.exitCode = 1;
}
