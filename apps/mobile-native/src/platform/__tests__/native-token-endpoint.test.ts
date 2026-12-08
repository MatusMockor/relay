import { NativeModules } from 'react-native';
import { googleIosRedirectUri, type MobileGoogleConfig } from '@relay/shared/domain';
import { NativeTokenEndpoint } from '../native-token-endpoint';

interface TokenPostCall {
  readonly url: string;
  readonly form: Record<string, string>;
  readonly timeoutMs: number;
}

const CLIENT_ID = '123456789012-abcdef.apps.googleusercontent.com';
const REDIRECT = googleIosRedirectUri(CLIENT_ID);

const PRODUCTION: MobileGoogleConfig = {
  clientId: CLIENT_ID,
  redirectUri: REDIRECT,
  ephemeralSession: false,
};

const E2E: MobileGoogleConfig = {
  ...PRODUCTION,
  authEndpoint: 'http://127.0.0.1:8096/auth',
  tokenEndpoint: 'http://127.0.0.1:8096/token',
  ephemeralSession: true,
};

const CODE_GRANT = {
  grant: 'authorization_code',
  code: 'code/1+2',
  codeVerifier: 'verifier-1',
  redirectUri: REDIRECT,
} as const;

const nativeTokenPost = (reply: unknown): TokenPostCall[] => {
  const calls: TokenPostCall[] = [];
  Reflect.set(NativeModules, 'RelayTokenPost', {
    post: (url: string, body: string, timeoutMs: number) => {
      calls.push({ url, form: Object.fromEntries(new URLSearchParams(body)), timeoutMs });
      return Promise.resolve(reply);
    },
  });
  return calls;
};

describe('NativeTokenEndpoint', () => {
  afterEach(() => {
    Reflect.deleteProperty(NativeModules, 'RelayTokenPost');
  });

  it('posts the grant with the configured client ID to the configured endpoint', async () => {
    const calls = nativeTokenPost({ status: 200, body: '{"access_token":"a"}' });

    const code = await new NativeTokenEndpoint(E2E).post(CODE_GRANT);
    const refresh = await new NativeTokenEndpoint(PRODUCTION).post({
      grant: 'refresh_token',
      refreshToken: 'refresh-1',
    });

    expect(code).toEqual({ status: 200, body: { access_token: 'a' } });
    expect(refresh).toEqual(code);
    expect(calls).toEqual([
      {
        url: 'http://127.0.0.1:8096/token',
        form: {
          client_id: CLIENT_ID,
          grant_type: 'authorization_code',
          code: 'code/1+2',
          code_verifier: 'verifier-1',
          redirect_uri: REDIRECT,
        },
        timeoutMs: 12_000,
      },
      {
        url: 'https://oauth2.googleapis.com/token',
        form: { client_id: CLIENT_ID, grant_type: 'refresh_token', refresh_token: 'refresh-1' },
        timeoutMs: 12_000,
      },
    ]);
  });

  it('refuses a grant with another redirect without a request', async () => {
    const calls = nativeTokenPost({ status: 200, body: '{}' });

    await expect(
      new NativeTokenEndpoint(PRODUCTION).post({
        ...CODE_GRANT,
        redirectUri: 'com.googleusercontent.apps.1-other:/oauth2redirect',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    expect(calls).toEqual([]);
  });

  it.each([
    [{ failure: 'redirect' }, 'Google token request failed: redirect'],
    [{ status: 307, body: '' }, 'Google token request failed: redirect'],
    [{ failure: 'network' }, 'Google token request failed: ENETUNREACH'],
    [{ failure: 'timeout' }, 'Google token request failed: ETIMEDOUT'],
    [{ failure: 'too_large' }, 'Google token request failed: too_large'],
  ])(
    'maps a redirect, a network failure, a timeout and an oversized reply to token failures (%j)',
    async (reply, message) => {
      nativeTokenPost(reply);

      await expect(new NativeTokenEndpoint(PRODUCTION).post(CODE_GRANT)).rejects.toMatchObject({
        code: 'provider_error',
        message,
      });
    },
  );

  it('answers a null body for a non JSON reply', async () => {
    nativeTokenPost({ status: 502, body: '<html>Bad gateway</html>' });

    expect(await new NativeTokenEndpoint(PRODUCTION).post(CODE_GRANT)).toEqual({
      status: 502,
      body: null,
    });
  });

  it.each([[{ status: 200 }], [{ failure: 'other' }], ['reply']])(
    'refuses a malformed native reply (%j)',
    async (reply) => {
      nativeTokenPost(reply);

      await expect(new NativeTokenEndpoint(PRODUCTION).post(CODE_GRANT)).rejects.toThrow(
        'Unexpected RelayTokenPost reply',
      );
    },
  );
});
