import { ProviderError } from './errors';
import { RateLimitedError } from './rate-limited-error';

export class ChatUnreachableError extends ProviderError {}

export class ChatRateLimitedError extends RateLimitedError {
  constructor(
    message: string,
    readonly retryAfterMs: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
