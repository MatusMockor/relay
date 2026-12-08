import { describe, expect, it } from 'vitest';
import { AuthBrowseResultSchema, PlatformCallSchema } from '../src/protocol/platform-call';
import { TOKEN_BODY_MAX_BYTES, TokenHttpResponseSchema } from '../src/protocol/token-grant';

const browse = {
  type: 'oauth.browse',
  flightId: 'let-1',
  url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x',
  redirectUri: 'com.googleusercontent.apps.1-a:/oauth2redirect',
  ephemeral: false,
};

describe('oauth protocol', () => {
  it('validates the oauth platform calls and results strictly', () => {
    const accepts = (value: unknown) => PlatformCallSchema.safeParse(value).success;
    const long = 'x'.repeat(4097);

    const refresh = { grant: 'refresh_token', refreshToken: 'obnova' };

    expect(accepts({ ...browse, extra: 1 })).toBe(false);
    expect(accepts({ ...browse, url: long })).toBe(false);
    expect(accepts({ ...browse, url: 'x'.repeat(4096) })).toBe(true);
    expect(accepts({ ...browse, ephemeral: 'nie' })).toBe(false);
    expect(accepts({ type: 'oauth.dismiss', flightId: 'let-1', reason: 'x' })).toBe(false);
    expect(accepts({ type: 'oauth.token', grant: { ...refresh, clientId: 'x' } })).toBe(false);
    expect(accepts({ type: 'oauth.token', grant: { ...refresh, refreshToken: long } })).toBe(false);
    expect(accepts({ type: 'oauth.token', grant: { grant: 'password', password: 'x' } })).toBe(
      false,
    );
    expect(accepts({ type: 'oauth.token', grant: refresh, url: 'https://x.test' })).toBe(false);

    const result = (value: unknown) => AuthBrowseResultSchema.safeParse(value).success;
    expect([{ type: 'success', url: 'a:/b' }, { type: 'cancel' }].map(result)).toEqual([
      true,
      true,
    ]);
    expect(
      [
        { type: 'dismiss' },
        { type: 'cancel', url: 'a:/b' },
        { type: 'success', url: long },
        { type: 'success' },
      ].map(result),
    ).toEqual([false, false, false, false]);

    const answer = (value: unknown) => TokenHttpResponseSchema.safeParse(value).success;
    const body = (bytes: number) => ({ token: 'a'.repeat(bytes - '{"token":""}'.length) });
    expect(answer({ status: 200, body: body(TOKEN_BODY_MAX_BYTES) })).toBe(true);
    expect(answer({ status: 200, body: body(TOKEN_BODY_MAX_BYTES + 1) })).toBe(false);
    expect(answer({ status: 400, body: null })).toBe(true);
    expect(
      [
        { status: 200, body: null, headers: {} },
        { status: 600, body: null },
        { status: 200, body: undefined },
        { status: 200, body: { at: new Date(0) } },
      ].map(answer),
    ).toEqual([false, false, false, false]);
  });
});
