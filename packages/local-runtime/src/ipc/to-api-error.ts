import { DeliveryUncertainError, isEngineError } from '@relay/engine';
import type { ApiErrorBody } from '@relay/shared/api';

export const toApiError = (error: unknown): ApiErrorBody => {
  if (error instanceof DeliveryUncertainError) {
    return { code: error.code, message: error.message, delivery: error.delivery };
  }
  if (isEngineError(error)) {
    return { code: error.code, message: error.message };
  }
  return { code: 'internal', message: 'Unexpected internal error' };
};
