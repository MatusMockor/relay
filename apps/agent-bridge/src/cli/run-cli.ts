import { ConfigurationError } from '../config/configuration-error';
import { loadEnvironment } from '../config/env-file';
import { summarizeFailure } from '../discord/log';
import { type CliContext, type CommandHandler, ExitCode, printLine } from './cli-context';
import { BRIDGE_USAGE, type BridgeCommand, type BridgeCommandName, parseCommand } from './command';
import { runDoctor } from './commands/doctor';
import { registerCommands } from './commands/register-commands';
import { startBridge } from './commands/start';
import { signInToT3 } from './commands/t3-sign-in';
import { SecretInputCancelledError } from './read-secret';

const handlers = ({ allowEdits }: BridgeCommand): Record<BridgeCommandName, CommandHandler> => ({
  start: startBridge,
  'register-commands': registerCommands,
  't3-sign-in': (context) => signInToT3(context, allowEdits),
  doctor: runDoctor,
});

const reportFailure = (context: CliContext, error: unknown): ExitCode => {
  if (error instanceof SecretInputCancelledError) {
    return ExitCode.cancelled;
  }
  if (error instanceof ConfigurationError) {
    printLine(context.stderr, error.message);
    return ExitCode.configuration;
  }
  const { name, code, status } = summarizeFailure(error);
  const details = [name, code, status].filter((part) => part !== null).join(', ');
  printLine(context.stderr, `Príkaz zlyhal (${details}).`);
  return ExitCode.failed;
};

export const runCli = async (args: readonly string[], context: CliContext): Promise<ExitCode> => {
  const command = parseCommand(args);
  if (command === null) {
    printLine(context.stderr, BRIDGE_USAGE);
    return ExitCode.failed;
  }
  try {
    const env = await loadEnvironment(context.env);
    return await handlers(command)[command.name]({ ...context, env });
  } catch (error) {
    return reportFailure(context, error);
  }
};
