import { AgentSourceError } from '../core/agent-source-error';

export type AgentWorkRefusal = 'notFound' | 'refused' | 'changed' | 'unsupported';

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

export const changedWork = (
  message = 'Stav sa medzitým zmenil, nič sa neodoslalo. Skontroluj ho a skús to znova.',
): AgentWorkError => new AgentWorkError('changed', message);

export const unsupportedWork = (): AgentWorkError =>
  new AgentWorkError('unsupported', 'Túto akciu tento zdroj v Relay nepodporuje.');
