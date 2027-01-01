import { AgentSourceError, AgentWorkError, type AgentWorkRefusal } from '@relay/agent-overview';
import { EngineError } from '@relay/engine';
import type { ApiErrorCode } from '@relay/shared/api';
import type { AgentWorkProblem } from '@relay/shared/domain';
import { WorkInterruptedError } from './until-aborted';

const OFFLINE_MESSAGE = 'Zdroj je teraz nedostupný.';
const INTERRUPTED_MESSAGE = 'Zdroj neodpovedal včas.';

const STATUS_CODES: Readonly<Record<AgentSourceError['status'], ApiErrorCode>> = {
  offline: 'provider_error',
  signInRequired: 'unauthorized',
  notConfigured: 'conflict',
};

const REFUSAL_CODES: Readonly<Record<AgentWorkRefusal, ApiErrorCode>> = {
  notFound: 'not_found',
  refused: 'conflict',
  changed: 'conflict',
  unsupported: 'not_implemented',
};

const codeOf = (error: AgentSourceError): ApiErrorCode =>
  error instanceof AgentWorkError ? REFUSAL_CODES[error.reason] : STATUS_CODES[error.status];

export const readable = (error: unknown): unknown => {
  if (error instanceof WorkInterruptedError) {
    return new EngineError('provider_error', INTERRUPTED_MESSAGE, { cause: error });
  }
  if (error instanceof AgentSourceError) {
    return new EngineError(codeOf(error), error.message, { cause: error });
  }
  return error;
};

export const problemOf = (error: unknown): AgentWorkProblem => {
  if (error instanceof AgentWorkError && error.reason === 'notFound') {
    return { code: 'notFound', message: error.message };
  }
  return error instanceof AgentSourceError
    ? { code: error.status, message: error.message }
    : { code: 'offline', message: OFFLINE_MESSAGE };
};

export const isLasting = (error: unknown): boolean => {
  if (error instanceof AgentWorkError) {
    return error.reason === 'notFound' || error.reason === 'unsupported';
  }
  return error instanceof AgentSourceError && error.status !== 'offline';
};

export const isChanged = (error: unknown): boolean =>
  error instanceof AgentWorkError && error.reason === 'changed';

export const isUnexpected = (error: unknown): boolean =>
  !(error instanceof AgentSourceError) && !(error instanceof WorkInterruptedError);
