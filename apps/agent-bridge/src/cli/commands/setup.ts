import { createBridgeSetup } from '@relay/discord-bridge';
import type { CliContext, ExitCode } from '../cli-context';
import type { SetupCommand } from '../command';
import { AcceptingDialog } from '../setup/accepting-dialog';
import { AnswerDialog } from '../setup/answer-dialog';
import { openAnswers } from '../setup/answer-source';
import { SetupConversation } from '../setup/setup-conversation';

export const runSetup = async (context: CliContext, options: SetupCommand): Promise<ExitCode> => {
  const { env, stdin, stdout, discordApiUrl } = context;
  const setup = createBridgeSetup({ env, discordApiUrl });
  const answers = openAnswers(stdin, stdout);
  const dialog = new AnswerDialog(answers, stdout);
  try {
    return await new SetupConversation({
      context,
      setup,
      dialog: options.acceptsAll ? new AcceptingDialog(dialog) : dialog,
      tokenFile: options.tokenFile,
      offersSteps: !options.acceptsAll,
    }).run();
  } finally {
    answers.close();
  }
};
