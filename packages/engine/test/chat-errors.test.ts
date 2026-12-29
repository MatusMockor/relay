import { describe, expect, it } from 'vitest';
import { ChatRateLimitedError, isEngineError, RateLimitedError } from '../src';

describe('ChatRateLimitedError', () => {
  it('is a rate limit that says how long to wait', () => {
    const error = new ChatRateLimitedError('Slack obmedzil počet volaní', 30_000);

    expect(error).toBeInstanceOf(RateLimitedError);
    expect(isEngineError(error)).toBe(true);
    expect(error).toMatchObject({ code: 'rate_limited', retryAfterMs: 30_000 });
  });
});
