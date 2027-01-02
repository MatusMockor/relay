import type { AgentWorkWrite } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { LostAnswerError } from './lost-answer-error';
import type { CommentSearch } from './owner-comment';
import { UnfinishedStartError } from './unfinished-start-error';

const UNCERTAIN =
  'Paperclip neodpovedal a nie je isté, či to prijal. Pozri si úlohu, kým to skúsiš znova.';
const UNVERIFIED =
  'Nedalo sa overiť, či to Paperclip prijal už prvýkrát, preto sa znova nič neposlalo.';

export interface PaperclipCommand<Value> {
  send(): Promise<Value>;
  landed(search: CommentSearch): Promise<{ readonly value: Value } | null>;
}

const done = <Value>(value: Value): AgentWorkWrite<Value> => ({ status: 'done', value });

export class WorkDelivery {
  private readonly unconfirmed = new Set<string>();

  async run<Value>(
    requestKey: string,
    command: PaperclipCommand<Value>,
    isRepeated = false,
  ): Promise<AgentWorkWrite<Value>> {
    const isRepeat = isRepeated || this.unconfirmed.has(requestKey);
    const earlier = isRepeat ? await this.earlier(requestKey, command) : null;
    if (earlier !== null) {
      return earlier;
    }
    try {
      const value = await command.send();
      this.unconfirmed.delete(requestKey);
      return done(value);
    } catch (error) {
      if (error instanceof UnfinishedStartError) {
        return { status: 'uncertain', message: error.message };
      }
      if (!(error instanceof LostAnswerError)) {
        throw error;
      }
      this.unconfirmed.add(requestKey);
      return this.settle(requestKey, command);
    }
  }

  private async earlier<Value>(
    requestKey: string,
    command: PaperclipCommand<Value>,
  ): Promise<AgentWorkWrite<Value> | null> {
    try {
      const landed = await command.landed('all');
      if (landed === null) {
        return null;
      }
      this.unconfirmed.delete(requestKey);
      return done(landed.value);
    } catch (error) {
      if (!(error instanceof AgentSourceError)) {
        throw error;
      }
      return { status: 'uncertain', message: `${error.message} ${UNVERIFIED}` };
    }
  }

  private async settle<Value>(
    requestKey: string,
    command: PaperclipCommand<Value>,
  ): Promise<AgentWorkWrite<Value>> {
    const landed = await command.landed('newest').catch(() => null);
    if (landed === null) {
      return { status: 'uncertain', message: UNCERTAIN };
    }
    this.unconfirmed.delete(requestKey);
    return done(landed.value);
  }
}
