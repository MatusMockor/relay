import type { OAuthCredentials } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createMobileOAuthHandlers,
  MOBILE_OAUTH_INPUTS,
} from '../../src/handlers/mobile-oauth-handlers';
import { createOAuthHandlers } from '../../src/handlers/oauth-handlers';
import type { GoogleOAuthCoordinator } from '../../src/oauth/google-oauth-coordinator';
import { IpcInvokeRouter } from '../../src/ipc/invoke-router';
import { FixedGoogleAuthorizer } from '../support/fixed-google-authorizer';
import { createGreenMailAccount } from '../support/greenmail';
import {
  type LocalCoreHarness,
  type LocalCoreOverrides,
  startLocalCore,
} from '../support/local-core-harness';
import { fakeGoogleIdToken, RecordingTokenTransport } from '../support/recording-token-transport';

const GRANT = {
  code: 'auth-code-1',
  codeVerifier: 'v'.repeat(43),
  redirectUri: 'http://127.0.0.1:53111/oauth/callback',
};

const CLIENT_ID = 'client-123.apps.googleusercontent.com';
const AUTHORIZE = 'oauth.google.authorize';
const SCOPE = 'https://mail.google.com/ openid email';

const storedCredentials = (accessToken: string): OAuthCredentials => ({
  kind: 'oauth',
  provider: 'gmail',
  accessToken,
  refreshToken: 'refresh-1',
  expiresAt: '2030-01-01T00:00:00.000Z',
  scope: SCOPE,
  subject: 'google-sub-1',
});

const mobileRouter = (coordinator: GoogleOAuthCoordinator) =>
  new IpcInvokeRouter(createMobileOAuthHandlers(coordinator), undefined, MOBILE_OAUTH_INPUTS);

describe('OAuth IPC handlers', () => {
  let harness: LocalCoreHarness;
  let authorizer: FixedGoogleAuthorizer;
  const cleanups: (() => Promise<void>)[] = [];

  const startCore = (overrides: LocalCoreOverrides): LocalCoreHarness => {
    const started = startLocalCore({ googleAuthorizer: authorizer, ...overrides });
    cleanups.push(() => started.close());
    return started;
  };

  beforeEach(() => {
    authorizer = new FixedGoogleAuthorizer({
      grant: GRANT,
      config: { clientId: CLIENT_ID, clientSecret: null },
    });
    harness = startLocalCore({ googleAuthorizer: authorizer });
  });

  afterEach(async () => {
    await harness.close();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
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

  it('refuses an account id on desktop', async () => {
    const transport = new RecordingTokenTransport();
    const { core } = startCore({ tokenTransport: transport });
    const credentials = storedCredentials('access-1');
    const existing = await core.services.accounts.createOAuth(LOCAL_USER_ID, {
      provider: 'gmail',
      email: 'jana@gmail.com',
      credentials,
    });
    transport.answer({
      access_token: 'access-2',
      refresh_token: 'refresh-2',
      expires_in: 3600,
      token_type: 'Bearer',
      scope: SCOPE,
    });

    const refused = await mobileRouter(core.oauth).dispatch({
      channel: AUTHORIZE,
      input: { mode: 'local', accountId: existing.id },
    });
    expect(refused).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(authorizer.calls).toEqual([]);

    const desktop = await new IpcInvokeRouter(createOAuthHandlers(core.oauth)).dispatch({
      channel: AUTHORIZE,
      input: { mode: 'local', loginHint: 'jana@gmail.com', accountId: existing.id },
    });
    expect(desktop).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(await core.vault.get(existing.id)).toEqual(credentials);
  });

  it('routes an account id to reconnect on mobile', async () => {
    const mailbox = await createGreenMailAccount();
    cleanups.push(() => mailbox.remove());
    const transport = new RecordingTokenTransport();
    const { core } = startCore({
      tokenTransport: transport,
      requireVerifiedGoogleIdentity: true,
      googleReconnect: true,
    });
    const created = await core.services.accounts.createOAuth(LOCAL_USER_ID, {
      provider: 'gmail',
      email: mailbox.email,
      credentials: storedCredentials(mailbox.password),
    });
    await core.services.accounts.update(LOCAL_USER_ID, created.id, {
      settings: {
        imap: { host: mailbox.host, port: mailbox.imapPort, secure: false },
        smtp: { host: mailbox.host, port: mailbox.smtpPort, secure: false },
        username: mailbox.email,
      },
    });
    transport.answer({
      access_token: mailbox.password,
      refresh_token: 'refresh-2',
      expires_in: 3600,
      token_type: 'Bearer',
      scope: SCOPE,
      id_token: fakeGoogleIdToken({
        sub: 'google-sub-1',
        email: mailbox.email,
        email_verified: true,
        aud: CLIENT_ID,
        iss: 'https://accounts.google.com',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    });

    const answer = await mobileRouter(core.oauth).dispatch({
      channel: AUTHORIZE,
      input: { mode: 'local', loginHint: mailbox.email, accountId: created.id },
    });

    expect(answer).toMatchObject({
      ok: true,
      data: { mode: 'local', account: { id: created.id } },
    });
    expect(authorizer.calls).toHaveLength(1);
    expect(await core.vault.get(created.id)).toMatchObject({
      refreshToken: 'refresh-2',
      subject: 'google-sub-1',
    });
    expect(await core.services.accounts.list(LOCAL_USER_ID)).toHaveLength(1);
  });
});
