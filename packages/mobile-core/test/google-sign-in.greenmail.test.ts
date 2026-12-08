import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createLocalMailClient } from '@relay/client/local';
import { GOOGLE_TEST_CLIENT_ID } from '@relay/config/test-infra';
import { deliverMail } from '@relay/local-runtime/testing';
import { describe, expect, it } from 'vitest';
import { signedIn, signIn, useGoogleSignInWorld } from './support/google-sign-in-world';

const SUBJECT = 'Vitaj v Gmaile';
const INVALID = 'Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.';
const DENIED = 'Prístup k pošte v Google účte nebol povolený.';
const NOT_CONFIGURED = 'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.';

describe('Google sign-in against GreenMail', () => {
  const world = useGoogleSignInWorld();
  const { start, databasePath, storedCredentials } = world;

  const deliver = () =>
    deliverMail(world.mailbox.account, {
      from: world.mailbox.email,
      subject: SUBJECT,
      text: 'Ahoj',
    });

  it('signs in with Google and syncs the Gmail account over XOAUTH2', async () => {
    const harness = start();
    const client = createLocalMailClient(harness.connection.bridge);

    const account = await signedIn(harness);
    await deliver();
    await client.syncNow(account.id);

    expect(account).toMatchObject({
      provider: 'gmail',
      email: world.mailbox.email,
      settings: {
        imap: { host: 'imap.gmail.com', port: 993, secure: true },
        smtp: { host: 'smtp.gmail.com', port: 465, secure: true },
      },
    });
    const { items } = await client.listThreads({ view: 'inbox' });
    expect(items.map((thread) => thread.subject)).toEqual([SUBJECT]);
    const [browse] = world.browser.browses;
    const authUrl = new URL(browse?.url ?? '');
    expect(browse?.ephemeral).toBe(true);
    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(world.stub.authUrl);
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('scope')).toBe('https://mail.google.com/ openid email');
    const [form] = world.stub.tokenForms;
    expect(form).toMatchObject({
      client_id: GOOGLE_TEST_CLIENT_ID,
      grant_type: 'authorization_code',
      redirect_uri: world.config.redirectUri,
    });
    expect(form).not.toHaveProperty('client_secret');
    const challenge = createHash('sha256')
      .update(form?.code_verifier ?? '')
      .digest('base64url');
    expect(challenge).toBe(authUrl.searchParams.get('code_challenge'));
    expect(await storedCredentials(account)).toMatchObject({
      kind: 'oauth',
      provider: 'gmail',
      subject: 'google-sub-7',
    });
    const files = [databasePath(), `${databasePath()}-wal`, `${databasePath()}-shm`];
    expect(existsSync(files[0] ?? '') && existsSync(files[1] ?? '')).toBe(true);
    expect(world.stub.secrets.length).toBe(3);
    expect(await world.leakedSecrets(harness)).toEqual([]);
  });

  it('refreshes an expired token through the app', async () => {
    const harness = start();
    const client = createLocalMailClient(harness.connection.bridge);
    const account = await signedIn(harness);
    const first = await storedCredentials(account);

    await world.time.advance((3600 - 60) * 1000);
    await client.syncNow(account.id);

    expect(world.stub.grants).toEqual(['authorization_code', 'refresh_token']);
    const second = await storedCredentials(account);
    expect(second).toMatchObject({ kind: 'oauth', subject: 'google-sub-7' });
    expect(first).not.toBeNull();
    expect(second?.accessToken).not.toBe(first?.accessToken);
    expect(Date.parse(second?.expiresAt ?? '')).toBeGreaterThan(Date.parse(first?.expiresAt ?? ''));
  });

  it('answers cancelled when the sheet is closed', async () => {
    const harness = start();
    world.browser.closesSheet = true;

    const result = await signIn(harness);

    expect(result).toEqual({
      ok: false,
      error: { code: 'provider_error', message: 'Prihlásenie cez Google bolo zrušené' },
    });
    expect(world.stub.grants).toEqual([]);
    expect(await harness.connection.bridge.invoke('local.accounts.list')).toEqual({
      ok: true,
      data: [],
    });
  });

  it('refuses a redirect with a wrong state', async () => {
    const harness = start();
    world.stub.behavior.auth = 'tamper-state';

    const result = await signIn(harness);

    expect(result).toEqual({ ok: false, error: { code: 'provider_error', message: INVALID } });
    expect(world.stub.grants).toEqual([]);
  });

  it('refuses a denied consent', async () => {
    const harness = start();
    world.stub.behavior.auth = 'deny';

    const result = await signIn(harness);

    expect(result).toEqual({ ok: false, error: { code: 'provider_error', message: DENIED } });
    expect(world.stub.grants).toEqual([]);
  });

  it('refuses a second account with the same address', async () => {
    const harness = start();
    const account = await signedIn(harness);
    const before = await world.secrets.get(`credentials/${account.id}`);

    const second = await signIn(harness);

    expect(second).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(await world.secrets.get(`credentials/${account.id}`)).toBe(before);
    expect(world.secrets.keys()).toEqual([`credentials/${account.id}`]);
  });

  it('answers not configured without a Google config', async () => {
    const harness = start(null);

    const result = await signIn(harness);

    expect(result).toEqual({
      ok: false,
      error: { code: 'validation_failed', message: NOT_CONFIGURED },
    });
    expect(world.browser.browses).toEqual([]);
    expect(world.stub.grants).toEqual([]);
  });

  it('refuses synced and Calendar requests on mobile', async () => {
    const harness = start();
    const { bridge } = harness.connection;

    const synced = await bridge.invoke('oauth.google.authorize', { mode: 'synced' });
    const calendar = await bridge.invoke('oauth.google.authorize', {
      mode: 'local',
      calendar: true,
    });
    const unknownField = await bridge.invoke('oauth.google.authorize', {
      mode: 'local',
      ...{ accountEmail: 'jana@gmail.com' },
    });

    expect(synced).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(calendar).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(unknownField).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(world.browser.browses).toEqual([]);
    expect(world.stub.grants).toEqual([]);
  });
});
