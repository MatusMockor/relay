import { loadEnvironment } from '@relay/discord-bridge';
import { type CliContext, type CommandHandler, ExitCode, printLine } from './cli-context';
import {
  BRIDGE_USAGE,
  type BridgeCommand,
  type BridgeCommandName,
  type ServiceCommand,
  parseCommand,
} from './command';
import { runDoctor } from './commands/doctor';
import { registerCommands } from './commands/register-commands';
import { runSetup } from './commands/setup';
import { startBridge } from './commands/start';
import { signInToT3 } from './commands/t3-sign-in';
import { reportFailure } from './report-failure';

const serviceHandlers = ({
  allowEdits,
}: ServiceCommand): Record<BridgeCommandName, CommandHandler> => ({
  start: startBridge,
  'register-commands': registerCommands,
  't3-sign-in': (context) => signInToT3(context, allowEdits),
  doctor: runDoctor,
});

const execute = async (command: BridgeCommand, context: CliContext): Promise<ExitCode> => {
  if (command.name === 'setup') {
    return runSetup(context, command);
  }
  const env = await loadEnvironment(context.env);
  return serviceHandlers(command)[command.name]({ ...context, env });
};

export const runCli = async (args: readonly string[], context: CliContext): Promise<ExitCode> => {
  const command = parseCommand(args);
  if (command === null) {
    printLine(context.stderr, BRIDGE_USAGE);
    return ExitCode.failed;
  }
  try {
    return await execute(command, context);
  } catch (error) {
    return reportFailure(context, error);
  }
};
