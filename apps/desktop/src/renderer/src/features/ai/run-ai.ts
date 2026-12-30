import type { MailClient } from '@relay/client';
import type { AiOutput, AiRunRequest } from '@relay/shared';
import { systemTimeZone } from '../calendar/calendar-time';

export const runAiToCompletion = (client: MailClient, request: AiRunRequest): Promise<AiOutput> =>
  new Promise((resolve, reject) => {
    const stop = client.runAi(request, (event) => {
      if (event.type === 'completed') {
        stop();
        resolve(event.output);
        return;
      }
      if (event.type === 'failed') {
        stop();
        reject(new Error(event.message));
      }
    });
  });

export const rewriteText = async (
  client: MailClient,
  text: string,
  instruction: string,
): Promise<string> => {
  const output = await runAiToCompletion(client, {
    input: { kind: 'rewrite', text, instruction, draftId: null },
  });
  const rewritten = output.kind === 'rewrite' || output.kind === 'chatAnswer' ? output.text : text;
  return rewritten.trim() === '' ? text : rewritten;
};

export const composeText = async (
  client: MailClient,
  instruction: string,
  recipient: string | null,
): Promise<string> => {
  const question = `Napíš krátky e-mail po slovensky${recipient === null ? '' : ` pre ${recipient}`}. Zadanie: ${instruction.trim() === '' ? 'stručná správa' : instruction}. Vráť iba text e-mailu.`;
  const output = await runAiToCompletion(client, {
    input: {
      kind: 'chatAnswer',
      question,
      threadId: null,
      history: [],
      timeZone: systemTimeZone(),
    },
  });
  return output.kind === 'chatAnswer' || output.kind === 'rewrite' ? output.text : '';
};
