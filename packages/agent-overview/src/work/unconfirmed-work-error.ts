import { AgentSourceError } from '../core/agent-source-error';

export class UnconfirmedWorkError extends AgentSourceError {
  constructor(message: string, options?: ErrorOptions) {
    super('offline', message, options);
    this.name = 'UnconfirmedWorkError';
  }
}
