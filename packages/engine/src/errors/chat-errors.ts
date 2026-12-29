import { RateLimitedError } from './rate-limited-error';

export class ChatRateLimitedError extends RateLimitedError {
  constructor(
    message: string,
    readonly retryAfterMs: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
