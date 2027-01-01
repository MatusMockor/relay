import { AgentSourceError } from '../../core/agent-source-error';

export class LostAnswerError extends AgentSourceError {
  constructor(cause?: unknown) {
    super('offline', 'Paperclip neodpovedal.', { cause });
    this.name = 'LostAnswerError';
  }
}
