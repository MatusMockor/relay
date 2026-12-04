import type { ApiErrorBody } from '@relay/shared/api';

export class CoreBootError extends Error {
  readonly error: ApiErrorBody;

  constructor(error: ApiErrorBody) {
    super(error.message);
    this.name = 'CoreBootError';
    this.error = error;
  }
}
