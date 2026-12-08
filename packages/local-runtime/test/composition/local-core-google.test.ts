import { GOOGLE_SIGN_IN_CANCELLED, type MailAccount } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import { GoogleIdentityUnverifiedError, OAuthCancelledError } from '../../src/oauth/oauth-errors';
import { FixedGoogleAuthorizer } from '../support/fixed-google-authorizer';
import { createGreenMailAccount } from '../support/greenmail';
import {
  type LocalCoreHarness,
  type LocalCoreOverrides,
  startLocalCore,
} from '../support/local-core-harness';
import { ManualTime } from '../support/manual-time';
import { fakeGoogleIdToken, RecordingTokenTransport } from '../support/recording-token-transport';

const CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';
const REDIRECT_URI = 'com.googleusercontent.apps.000000000000-relaye2e:/oauth2redirect';
const TOKEN_URL = 'https://token.relay.test/token';
const VERIFIER = 'v'.repeat(43);
const UNVERIFIED = 'Google nepotvrdil, ktorý účet si použil. Skús to znova.';
const CONFIG = { clientId: CLIENT_ID, clientSecret: null, tokenEndpoint: TOKEN_URL };

const IN_AN_HOUR = Date.parse('2026-11-15T09:00:00.000Z') / 1000;

const verifiedClaims = (email: string): Record<string, unknown> => ({
  sub: 'google-sub-1',
  email,
  email_verified: true,
  aud: CLIENT_ID,
  iss: 'https://accounts.google.com',
  exp: IN_AN_HOUR,
});

const withoutClaim = (claim: string): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(verifiedClaims('jana@gmail.com')).filter(([key]) => key !== claim),
  );

const codeReply = (claims: Record<string, unknown> | null) => ({
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  expires_in: 3600,
  token_type: 'Bearer',
  scope: 'https://mail.google.com/ openid email',
  ...(claims === null ? {} : { id_token: fakeGoogleIdToken(claims) }),
});

describe('createLocalCore Google sign-in', () => {
  let harness: LocalCoreHarness | null = null;
  let time: ManualTime;
  let transport: RecordingTokenTransport;
  let authorizer: FixedGoogleAuthorizer;

  const start = (overrides: LocalCoreOverrides = {}): LocalCoreHarness => {
    harness = startLocalCore({
      clock: time,
      googleClient: { load: () => Promise.resolve(CONFIG) },
      googleAuthorizer: authorizer,
      tokenTransport: transport,
      verifyGoogleAccounts: false,
      ...overrides,
    });
    return harness;
  };

  const signIn = async (
    core: LocalCoreHarness['core'],
    loginHint: string,
  ): Promise<MailAccount> => {
    const output = await core.oauth.authorize({ mode: 'local', loginHint });
    assert(output.mode === 'local', 'the sign-in did not answer a local account');
    return output.account;
  };

  beforeEach(() => {
    time = new ManualTime();
    transport = new RecordingTokenTransport();
    authorizer = new FixedGoogleAuthorizer({
      grant: { code: 'auth-code-1', codeVerifier: VERIFIER, redirectUri: REDIRECT_URI },
      config: CONFIG,
    });
  });

  afterEach(async () => {
    await harness?.close();
    harness = null;
  });

  it('creates a Gmail account with the given token transport', async () => {
    const { core } = start();
    transport.answer(codeReply(null));

    const account = await signIn(core, 'jana@gmail.com');

    expect(account).toMatchObject({ provider: 'gmail', email: 'jana@gmail.com' });
    expect(transport.forms).toEqual([
      {
        url: TOKEN_URL,
        form: {
          client_id: CLIENT_ID,
          grant_type: 'authorization_code',
          code: 'auth-code-1',
          code_verifier: VERIFIER,
          redirect_uri: REDIRECT_URI,
        },
      },
    ]);
    expect(await core.vault.get(account.id)).toMatchObject({
      kind: 'oauth',
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresAt: '2026-11-15T09:00:00.000Z',
    });
  });

  it('refreshes through the given token transport', async () => {
    const mailbox = await createGreenMailAccount();
    try {
      const { core } = start({ requireVerifiedGoogleIdentity: true });
      transport.answer(codeReply(verifiedClaims(mailbox.email)));
      const account = await signIn(core, mailbox.email);
      const stored = await core.vault.get(account.id);
      assert(stored !== null, 'the signed in account has no credentials');
      await time.advance(3_600_000);
      transport.answer({ access_token: mailbox.password, expires_in: 3600, token_type: 'Bearer' });

      await core.mail.mailSender.verify(
        {
          ...account,
          settings: {
            imap: { host: mailbox.host, port: mailbox.imapPort, secure: false },
            smtp: { host: mailbox.host, port: mailbox.smtpPort, secure: false },
            username: mailbox.email,
          },
        },
        stored,
      );

      expect(transport.forms[1]).toEqual({
        url: TOKEN_URL,
        form: { client_id: CLIENT_ID, grant_type: 'refresh_token', refresh_token: 'refresh-1' },
      });
      expect(transport.forms).toHaveLength(2);
      expect(await core.vault.get(account.id)).toMatchObject({
        accessToken: mailbox.password,
        refreshToken: 'refresh-1',
        expiresAt: '2026-11-15T10:00:00.000Z',
        subject: 'google-sub-1',
      });
    } finally {
      await mailbox.remove();
    }
  });

  it('rejects with the cancelled text when the flight is cancelled', async () => {
    const { core } = start();
    const release = authorizer.holdUntilReleased();

    const pending = core.oauth.authorize({ mode: 'local', loginHint: 'jana@gmail.com' });
    core.oauth.cancel();
    release();

    await expect(pending).rejects.toBeInstanceOf(OAuthCancelledError);
    await expect(pending).rejects.toThrow(GOOGLE_SIGN_IN_CANCELLED);
    expect(transport.forms).toEqual([]);
    expect(await core.services.accounts.list(LOCAL_USER_ID)).toEqual([]);
  });

  it('binds the account to a verified Google identity', async () => {
    const { core } = start({ requireVerifiedGoogleIdentity: true });
    transport.answer(
      codeReply({ ...verifiedClaims('jana@gmail.com'), iss: 'accounts.google.com' }),
    );

    const account = await signIn(core, 'iny@gmail.com');

    expect(account.email).toBe('jana@gmail.com');
    expect(await core.vault.get(account.id)).toMatchObject({
      kind: 'oauth',
      refreshToken: 'refresh-1',
      subject: 'google-sub-1',
    });
  });

  it('refuses an unverified identity', async () => {
    const { core } = start({ requireVerifiedGoogleIdentity: true });
    const replies = [
      codeReply(null),
      codeReply({
        ...verifiedClaims('jana@gmail.com'),
        aud: 'iny-klient.apps.googleusercontent.com',
      }),
      codeReply({ ...verifiedClaims('jana@gmail.com'), email_verified: false }),
      codeReply(withoutClaim('iss')),
      codeReply({ ...verifiedClaims('jana@gmail.com'), iss: 'https://accounts.relay.test' }),
      codeReply({ ...verifiedClaims('jana@gmail.com'), exp: IN_AN_HOUR - 3600 }),
      codeReply(withoutClaim('exp')),
      codeReply(verifiedClaims('jana-at-gmail.com')),
    ];

    for (const reply of replies) {
      transport.answer(reply);
      const refused = core.oauth.authorize({ mode: 'local', loginHint: 'jana@gmail.com' });
      await expect(refused).rejects.toBeInstanceOf(GoogleIdentityUnverifiedError);
      await expect(refused).rejects.toMatchObject({
        code: 'validation_failed',
        message: UNVERIFIED,
      });
    }

    expect(transport.forms).toHaveLength(replies.length);
    expect(await core.services.accounts.list(LOCAL_USER_ID)).toEqual([]);
  });

  it('keeps desktop email handling without identity binding', async () => {
    const { core } = start();
    transport.answer(codeReply({ email: 'jana@gmail.com', email_verified: false }));

    const account = await signIn(core, 'iny@gmail.com');

    expect(account.email).toBe('jana@gmail.com');
    const stored = await core.vault.get(account.id);
    expect(stored).toMatchObject({ kind: 'oauth', refreshToken: 'refresh-1' });
    expect(stored).not.toHaveProperty('subject');
  });
});
