import type { AgentWorkWrite } from '@relay/shared/domain';
import { LostAnswerError } from './lost-answer-error';
import { UnfinishedStartError } from './unfinished-start-error';

const UNCERTAIN =
  'Paperclip neodpovedal a nie je isté, či to prijal. Pozri si úlohu, kým to skúsiš znova.';

export interface PaperclipCommand<Value> {
  send(): Promise<Value>;
  landed(): Promise<{ readonly value: Value } | null>;
}

const done = <Value>(value: Value): AgentWorkWrite<Value> => ({ status: 'done', value });

export class WorkDelivery {
  private readonly unconfirmed = new Set<string>();

  async run<Value>(
    requestKey: string,
    command: PaperclipCommand<Value>,
  ): Promise<AgentWorkWrite<Value>> {
    const earlier = this.unconfirmed.has(requestKey) ? await command.landed() : null;
    if (earlier !== null) {
      this.unconfirmed.delete(requestKey);
      return done(earlier.value);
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

  private async settle<Value>(
    requestKey: string,
    command: PaperclipCommand<Value>,
  ): Promise<AgentWorkWrite<Value>> {
    const landed = await command.landed().catch(() => null);
    if (landed === null) {
      return { status: 'uncertain', message: UNCERTAIN };
    }
    this.unconfirmed.delete(requestKey);
    return done(landed.value);
  }
}
