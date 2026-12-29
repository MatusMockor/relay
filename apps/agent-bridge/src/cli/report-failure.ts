import { ConfigurationError } from '../config/configuration-error';
import { summarizeFailure } from '../discord/log';
import { type CliContext, ExitCode, printLine } from './cli-context';
import { SecretInputCancelledError } from './read-secret';

export const reportFailure = ({ stderr }: Pick<CliContext, 'stderr'>, error: unknown): ExitCode => {
  if (error instanceof SecretInputCancelledError) {
    return ExitCode.cancelled;
  }
  if (error instanceof ConfigurationError) {
    printLine(stderr, error.message);
    return ExitCode.configuration;
  }
  const { name, code, status } = summarizeFailure(error);
  const details = [name, code, status].filter((part) => part !== null).join(', ');
  printLine(stderr, `Príkaz zlyhal (${details}).`);
  return ExitCode.failed;
};
