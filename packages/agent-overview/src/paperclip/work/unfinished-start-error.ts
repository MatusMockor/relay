import { AgentSourceError } from '../../core/agent-source-error';

export class UnfinishedStartError extends AgentSourceError {
  constructor(message: string, cause: unknown) {
    super('offline', message, { cause });
    this.name = 'UnfinishedStartError';
  }
}
