import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalMailClient } from '@relay/client/local';
import {
  createGoogleMailbox,
  GOOGLE_TEST_CLIENT_ID,
  type GoogleMailbox,
  type GoogleSignInStub,
  googleTestConfig,
  startGoogleSignInStub,
  testInfra,
} from '@relay/config/test-infra';
import { deliverMail, ManualTime, MemorySecretStore } from '@relay/local-runtime/testing';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import {
  type MailAccount,
  type MobileGoogleConfig,
  type OAuthCredentials,
  OAuthCredentialsSchema,
} from '@relay/shared/domain';
import { openDatabase } from '@relay/store-sqlite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type CoreHostHarness, startCoreHostHarness } from './support/core-host-harness';
import {
  FetchTokenEndpoint,
  gmailRoutes,
  RedirectAuthBrowser,
} from './support/google-sign-in-fixture';
import { createTestPlatform } from './support/platform-services';

const SUBJECT = 'Vitaj v Gmaile';
const INVALID = 'Prihlásenie cez Google sa nepodarilo overiť. Skús to znova.';
const DENIED = 'Prístup k pošte v Google účte nebol povolený.';
const NOT_CONFIGURED = 'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.';

describe('Google sign-in against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];
  let restoreSockets: () => void = () => undefined;
  let mailbox: GoogleMailbox;
  let stub: GoogleSignInStub;
  let config: MobileGoogleConfig;
  let browser: RedirectAuthBrowser;
  let secrets: MemorySecretStore;
  let time: ManualTime;
  let directory: string;

  beforeAll(() => {
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  beforeEach(async () => {
    mailbox = createGoogleMailbox(testInfra.greenmail);
    stub = await startGoogleSignInStub({
      email: mailbox.email,
      subject: 'google-sub-7',
      issueAccessToken: () => mailbox.issueAccessToken(),
      clientId: GOOGLE_TEST_CLIENT_ID,
    });
    directory = await mkdtemp(join(tmpdir(), 'relay-google-'));
    config = googleTestConfig(stub);
    browser = new RedirectAuthBrowser();
    secrets = new MemorySecretStore();
    time = new ManualTime();
    cleanups.push(
      () => rm(directory, { recursive: true, force: true }),
      () => mailbox.remove(),
      () => stub.close(),
    );
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const databasePath = (): string => join(directory, 'relay.sqlite');

  const start = (google: MobileGoogleConfig | null = config): CoreHostHarness => {
    const platform = createTestPlatform(secrets, {
      authBrowser: browser,
      tokenEndpoint: new FetchTokenEndpoint(config),
    });
    const harness = startCoreHostHarness({
      platform,
      openDatabase: () => openDatabase(databasePath(), { transactionScope: 'explicit' }),
      routes: gmailRoutes(),
      clock: time,
      logLevel: 'debug',
      ...(google === null ? {} : { google }),
    });
    cleanups.push(() => harness.close());
    return harness;
  };

  const signIn = (harness: CoreHostHarness) =>
    harness.connection.bridge.invoke('oauth.google.authorize', { mode: 'local' });

  const signedIn = async (harness: CoreHostHarness): Promise<MailAccount> => {
    const result = await signIn(harness);
    expect(result).toMatchObject({ ok: true, data: { mode: 'local' } });
    return result.ok && result.data.mode === 'local' ? result.data.account : ({} as MailAccount);
  };

  const storedCredentials = async (account: MailAccount): Promise<OAuthCredentials | null> => {
    const raw = await secrets.get(`credentials/${account.id}`);
    const parsed = OAuthCredentialsSchema.safeParse(JSON.parse(raw ?? 'null'));
    expect(parsed.success).toBe(true);
    return parsed.success ? parsed.data : null;
  };

  const deliver = () =>
    deliverMail(mailbox.account, { from: mailbox.email, subject: SUBJECT, text: 'Ahoj' });

  it('signs in with Google and syncs the Gmail account over XOAUTH2', async () => {
    const harness = start();
    const client = createLocalMailClient(harness.connection.bridge);

    const account = await signedIn(harness);
    await deliver();
    await client.syncNow(account.id);

    expect(account).toMatchObject({
      provider: 'gmail',
      email: mailbox.email,
      settings: {
        imap: { host: 'imap.gmail.com', port: 993, secure: true },
        smtp: { host: 'smtp.gmail.com', port: 465, secure: true },
      },
    });
    const { items } = await client.listThreads({ view: 'inbox' });
    expect(items.map((thread) => thread.subject)).toEqual([SUBJECT]);
    const [browse] = browser.browses;
    const authUrl = new URL(browse?.url ?? '');
    expect(browse?.ephemeral).toBe(true);
    expect(`${authUrl.origin}${authUrl.pathname}`).toBe(stub.authUrl);
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('scope')).toBe('https://mail.google.com/ openid email');
    const [form] = stub.tokenForms;
    expect(form).toMatchObject({
      client_id: GOOGLE_TEST_CLIENT_ID,
      grant_type: 'authorization_code',
      redirect_uri: config.redirectUri,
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
    const contents = await Promise.all(
      files.filter((file) => existsSync(file)).map((file) => readFile(file)),
    );
    expect(stub.secrets.length).toBe(3);
    const leaks = stub.secrets.filter(
      (secret) =>
        contents.some((content) => content.includes(secret)) ||
        harness.logs.some((line) => line.includes(secret)),
    );
    expect(leaks).toEqual([]);
  });

  it('refreshes an expired token through the app', async () => {
    const harness = start();
    const client = createLocalMailClient(harness.connection.bridge);
    const account = await signedIn(harness);
    const first = await storedCredentials(account);

    await time.advance((3600 - 60) * 1000);
    await client.syncNow(account.id);

    expect(stub.grants).toEqual(['authorization_code', 'refresh_token']);
    const second = await storedCredentials(account);
    expect(second).toMatchObject({ kind: 'oauth', subject: 'google-sub-7' });
    expect(first).not.toBeNull();
    expect(second?.accessToken).not.toBe(first?.accessToken);
    expect(Date.parse(second?.expiresAt ?? '')).toBeGreaterThan(Date.parse(first?.expiresAt ?? ''));
  });

  it('answers cancelled when the sheet is closed', async () => {
    const harness = start();
    browser.closesSheet = true;

    const result = await signIn(harness);

    expect(result).toEqual({
      ok: false,
      error: { code: 'provider_error', message: 'Prihlásenie cez Google bolo zrušené' },
    });
    expect(stub.grants).toEqual([]);
    expect(await harness.connection.bridge.invoke('local.accounts.list')).toEqual({
      ok: true,
      data: [],
    });
  });

  it('refuses a redirect with a wrong state', async () => {
    const harness = start();
    stub.behavior.auth = 'tamper-state';

    const result = await signIn(harness);

    expect(result).toEqual({ ok: false, error: { code: 'provider_error', message: INVALID } });
    expect(stub.grants).toEqual([]);
  });

  it('refuses a denied consent', async () => {
    const harness = start();
    stub.behavior.auth = 'deny';

    const result = await signIn(harness);

    expect(result).toEqual({ ok: false, error: { code: 'provider_error', message: DENIED } });
    expect(stub.grants).toEqual([]);
  });

  it('refuses a second account with the same address', async () => {
    const harness = start();
    const account = await signedIn(harness);
    const before = await secrets.get(`credentials/${account.id}`);

    const second = await signIn(harness);

    expect(second).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(await secrets.get(`credentials/${account.id}`)).toBe(before);
    expect(secrets.keys()).toEqual([`credentials/${account.id}`]);
  });

  it('answers not configured without a Google config', async () => {
    const harness = start(null);

    const result = await signIn(harness);

    expect(result).toEqual({
      ok: false,
      error: { code: 'validation_failed', message: NOT_CONFIGURED },
    });
    expect(browser.browses).toEqual([]);
    expect(stub.grants).toEqual([]);
  });

  it('refuses synced and Calendar requests on mobile', async () => {
    const harness = start();
    const { bridge } = harness.connection;

    const synced = await bridge.invoke('oauth.google.authorize', { mode: 'synced' });
    const calendar = await bridge.invoke('oauth.google.authorize', {
      mode: 'local',
      calendar: true,
    });

    expect(synced).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(calendar).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(browser.browses).toEqual([]);
    expect(stub.grants).toEqual([]);
  });
});
