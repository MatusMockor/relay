import { ConflictError, isEngineError, ValidationError } from '@relay/engine';
import { sqliteConstraintOf } from './sqlite-constraint';

export const translateSqliteError = (error: unknown): unknown => {
  if (isEngineError(error)) {
    return error;
  }
  const constraint = sqliteConstraintOf(error);
  if (constraint === 'conflict') {
    return new ConflictError('The record conflicts with an existing record', { cause: error });
  }
  if (constraint === 'foreign-key') {
    return new ValidationError('The record references a missing entity', { cause: error });
  }
  return error;
};
