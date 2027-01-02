import type { AgentSourceStatus } from '@relay/shared/domain';

export type AgentSourceFailure = Exclude<AgentSourceStatus, 'ok'>;

export class AgentSourceError extends Error {
  constructor(
    readonly status: AgentSourceFailure,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AgentSourceError';
  }
}

export const isSignInRequired = (error: unknown): boolean =>
  error instanceof AgentSourceError && error.status === 'signInRequired';

export class ForbiddenCallError extends Error {
  constructor(call: string) {
    super(`Relay may only read agent services, refused: ${call}`);
    this.name = 'ForbiddenCallError';
  }
}
