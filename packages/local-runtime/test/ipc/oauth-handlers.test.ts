import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createMobileOAuthHandlers,
  MOBILE_OAUTH_INPUTS,
} from '../../src/handlers/mobile-oauth-handlers';
import { createOAuthHandlers } from '../../src/handlers/oauth-handlers';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { FixedGoogleAuthorizer } from '../support/fixed-google-authorizer';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';

const GRANT = {
  code: 'auth-code-1',
  codeVerifier: 'v'.repeat(43),
  redirectUri: 'http://127.0.0.1:53111/oauth/callback',
};

describe('OAuth IPC handlers', () => {
  let harness: LocalCoreHarness;
  let authorizer: FixedGoogleAuthorizer;

  beforeEach(() => {
    authorizer = new FixedGoogleAuthorizer({
      grant: GRANT,
      config: { clientId: 'client-123.apps.googleusercontent.com', clientSecret: null },
    });
    harness = startLocalCore({ googleAuthorizer: authorizer });
  });

  afterEach(async () => {
    await harness.close();
  });

  it('serves oauth.google.authorize and oauth.google.cancel', async () => {
    const router = new IpcInvokeRouter(createOAuthHandlers(harness.core.oauth));

    const authorized = await router.dispatch({
      channel: 'oauth.google.authorize',
      input: { mode: 'synced', calendar: true },
    });
    const cancelled = await router.dispatch({ channel: 'oauth.google.cancel', input: undefined });

    expect(authorized).toEqual({ ok: true, data: { mode: 'synced', grant: GRANT } });
    expect(cancelled).toEqual({ ok: true, data: { ok: true } });
    expect(authorizer.calls).toHaveLength(1);
  });

  it('keeps unknown fields out of the desktop authorize input', async () => {
    const router = new IpcInvokeRouter(createOAuthHandlers(harness.core.oauth));

    const authorized = await router.dispatch({
      channel: 'oauth.google.authorize',
      input: { mode: 'synced', accountId: 'acc_1' },
    });

    expect(authorized).toEqual({ ok: true, data: { mode: 'synced', grant: GRANT } });
  });

  it('refuses synced and Calendar requests on mobile', async () => {
    const router = new IpcInvokeRouter(
      createMobileOAuthHandlers(harness.core.oauth),
      undefined,
      MOBILE_OAUTH_INPUTS,
    );

    const answers = await Promise.all(
      [
        { mode: 'synced' },
        { mode: 'local', calendar: true },
        { mode: 'local', accountId: 'acc_1' },
      ].map((input) => router.dispatch({ channel: 'oauth.google.authorize', input })),
    );

    for (const answer of answers) {
      expect(answer).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    }
    expect(await router.dispatch({ channel: 'oauth.google.cancel', input: undefined })).toEqual({
      ok: true,
      data: { ok: true },
    });
    expect(authorizer.calls).toEqual([]);
  });
});
