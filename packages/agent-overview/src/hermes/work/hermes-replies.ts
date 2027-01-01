import type { AgentWorkWrite } from '@relay/shared/domain';
import type { AgentWorkReplyOf } from '../../work/agent-work-source';
import type { HermesSessionWriter } from './hermes-session-writer';
import { isAdmitted, preparePrompt } from './prompt-sender';
import { UnconfirmedWrites } from './write-outcome';

const UNCERTAIN = 'Hermes nepotvrdil prijatie správy. Skontroluj, či je už v rozhovore.';

export class HermesReplies {
  private readonly unconfirmed = new UnconfirmedWrites();

  constructor(private readonly writer: HermesSessionWriter) {}

  send(
    { ref, text, files, requestKey }: AgentWorkReplyOf<'hermes'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<null>> {
    const prompt = { ref, text, files, key: requestKey };
    return this.writer.attached(ref, signal, async ({ socket, snapshot }) => {
      if (this.unconfirmed.has(requestKey) && (await isAdmitted(socket, snapshot, prompt))) {
        return { status: 'done', value: null };
      }
      const submit = await preparePrompt(socket, snapshot, prompt);
      return this.unconfirmed.confirm(requestKey, submit, UNCERTAIN);
    });
  }
}
