import { StructuredLogger, systemClock, systemTimers } from '@relay/local-runtime';
import { googleIosRedirectUri, type MobileGoogleConfig } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { PlatformCalls } from '../src/core/platform-calls';
import { RemoteTokenTransport } from '../src/core/remote-token-transport';
import { TOKEN_BODY_MAX_BYTES } from '../src/protocol/token-grant';
import { RecordingTokenEndpoint } from './support/google-services';
import { startPlatformLoop } from './support/platform-loop';
import { createTestPlatform } from './support/platform-services';
import { refusingAuthBrowser } from '../src/rn/google-platform';

const CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';
const TOKEN_URL = 'http://127.0.0.1:9/token';
const CONFIG: MobileGoogleConfig = {
  clientId: CLIENT_ID,
  redirectUri: googleIosRedirectUri(CLIENT_ID),
  tokenEndpoint: TOKEN_URL,
  ephemeralSession: true,
};
const VERIFIER = 'v'.repeat(43);
const CODE_FORM = {
  client_id: CLIENT_ID,
  grant_type: 'authorization_code',
  code: 'kod-1',
  code_verifier: VERIFIER,
  redirect_uri: CONFIG.redirectUri,
};
const REFRESH_FORM = {
  client_id: CLIENT_ID,
  grant_type: 'refresh_token',
  refresh_token: 'obnova-1',
};
const OK_REPLY = { status: 200, body: { access_token: 'pristup-1', expires_in: 3600 } };

const transportOver = () => {
  const endpoint = new RecordingTokenEndpoint();
  const loop = startPlatformLoop(
    createTestPlatform(undefined, { authBrowser: refusingAuthBrowser, tokenEndpoint: endpoint }),
  );
  return { endpoint, loop, transport: new RemoteTokenTransport(CONFIG, loop.calls) };
};

const answeringCalls = (value: unknown): PlatformCalls => {
  const calls: PlatformCalls = new PlatformCalls(
    (message) => {
      if (message.type === 'platform.call') {
        queueMicrotask(() => {
          calls.settle(message.id, { ok: true, value });
        });
      }
    },
    { timers: systemTimers, logger: new StructuredLogger([], systemClock) },
  );
  return calls;
};

describe('RemoteTokenTransport', () => {
  it('sends the two grants as strict platform calls', async () => {
    const { endpoint, loop, transport } = transportOver();
    endpoint.answer(OK_REPLY);
    endpoint.answer({ status: 400, body: { error: 'invalid_grant' } });

    const exchanged = await transport.postForm(TOKEN_URL, CODE_FORM);
    const refreshed = await transport.postForm(TOKEN_URL, REFRESH_FORM);

    expect(exchanged).toEqual(OK_REPLY);
    expect(refreshed).toEqual({ status: 400, body: { error: 'invalid_grant' } });
    const grants = [
      {
        grant: 'authorization_code',
        code: 'kod-1',
        codeVerifier: VERIFIER,
        redirectUri: CONFIG.redirectUri,
      },
      { grant: 'refresh_token', refreshToken: 'obnova-1' },
    ];
    expect(loop.posted).toEqual(grants.map((grant) => ({ type: 'oauth.token', grant })));
    expect(endpoint.grants).toEqual(grants);
  });

  it('refuses token forms outside the two grants', async () => {
    const { endpoint, loop, transport } = transportOver();
    const refused = [
      { url: TOKEN_URL, form: { ...CODE_FORM, client_secret: 'tajne' } },
      { url: TOKEN_URL, form: { ...REFRESH_FORM, scope: 'email' } },
      { url: TOKEN_URL, form: { ...CODE_FORM, code_verifier: '' } },
      {
        url: TOKEN_URL,
        form: Object.fromEntries(
          Object.entries(CODE_FORM).filter(([key]) => key !== 'code_verifier'),
        ),
      },
      { url: TOKEN_URL, form: { ...CODE_FORM, client_id: 'iny.apps.googleusercontent.com' } },
      { url: TOKEN_URL, form: { ...REFRESH_FORM, client_id: 'iny.apps.googleusercontent.com' } },
      { url: TOKEN_URL, form: { ...CODE_FORM, redirect_uri: 'https://relay.test/oauth2redirect' } },
      { url: TOKEN_URL, form: { ...CODE_FORM, grant_type: 'password' } },
      { url: 'https://oauth2.googleapis.com/token', form: CODE_FORM },
      { url: `${TOKEN_URL}?x=1`, form: REFRESH_FORM },
    ];

    for (const { url, form } of refused) {
      await expect(transport.postForm(url, form)).rejects.toMatchObject({
        code: 'validation_failed',
        message: 'Google token request is not allowed',
      });
    }

    expect(loop.posted).toEqual([]);
    expect(endpoint.grants).toEqual([]);
  });

  it('refuses an oversized or malformed answer', async () => {
    const { endpoint, transport } = transportOver();
    const oversized = { status: 200, body: { access_token: 'a'.repeat(TOKEN_BODY_MAX_BYTES) } };
    const malformed = [
      oversized,
      { status: 99, body: null },
      { status: 200, body: null, extra: true },
      { status: 200 },
    ];
    malformed.forEach((reply) => {
      endpoint.answer(reply);
    });

    for (const _reply of malformed) {
      await expect(transport.postForm(TOKEN_URL, REFRESH_FORM)).rejects.toMatchObject({
        code: 'validation_failed',
      });
    }
    for (const reply of malformed) {
      const direct = new RemoteTokenTransport(CONFIG, answeringCalls(reply));
      await expect(direct.postForm(TOKEN_URL, REFRESH_FORM)).rejects.toMatchObject({
        code: 'validation_failed',
        message: 'Unexpected platform result for oauth.token',
      });
    }
  });
});
