import { AgentSourceError } from '../core/agent-source-error';

export type AgentWorkRefusal = 'notFound' | 'refused' | 'unsupported';

export class AgentWorkError extends AgentSourceError {
  constructor(
    readonly reason: AgentWorkRefusal,
    message: string,
    options?: ErrorOptions,
  ) {
    super('offline', message, options);
    this.name = 'AgentWorkError';
  }
}

export const unsupportedWork = (): AgentWorkError =>
  new AgentWorkError('unsupported', 'Túto akciu tento zdroj v Relay nepodporuje.');
