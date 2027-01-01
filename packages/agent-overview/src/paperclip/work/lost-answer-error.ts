import { UnconfirmedWorkError } from '../../work/unconfirmed-work-error';

export class LostAnswerError extends UnconfirmedWorkError {
  constructor(cause?: unknown) {
    super('Paperclip neodpovedal.', { cause });
    this.name = 'LostAnswerError';
  }
}
