import {
  createGoogleMailbox,
  GOOGLE_TEST_CLIENT_ID,
  GOOGLE_TEST_REDIRECT_URI,
  type GoogleMailbox,
  type GoogleSignInStub,
  startGoogleSignInStub,
  testInfra,
} from '@relay/config/test-infra';
import { fetchTokenTransport } from '@relay/mail-core';
import { TaskListQuerySchema, ThreadListQuerySchema } from '@relay/shared/api';
import { type AccountId, GOOGLE_ACCOUNT_MISMATCH, type MailAccount } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import type { GoogleClientConfig } from '../../src/oauth/google-client-config-source';
import { deliverMail } from '../support/greenmail';
import { type LocalCoreHarness, startLocalCore } from '../support/local-core-harness';
import { ManualTime } from '../support/manual-time';
import { RedirectGoogleAuthorizer } from '../support/redirect-google-authorizer';

type Core = LocalCoreHarness['core'];

describe('createLocalCore Google re-sign-in', () => {
  let harness: LocalCoreHarness;
  let mailbox: GoogleMailbox;
  let stub: GoogleSignInStub;
  const identity = { email: '', subject: 'google-sub-1' };
  const issuing = { revoked: false };

  const authorize = async (core: Core, accountId?: AccountId): Promise<MailAccount> => {
    const output = await core.oauth.authorize({
      mode: 'local',
      loginHint: mailbox.email,
      ...(accountId === undefined ? {} : { accountId }),
    });
    assert(output.mode === 'local', 'the sign-in did not answer a local account');
    return output.account;
  };

  const signedInAccount = async (core: Core): Promise<MailAccount> => {
    const account = await authorize(core);
    const { host, imapPort, smtpPort } = mailbox.account;
    return core.services.accounts.update(LOCAL_USER_ID, account.id, {
      settings: {
        imap: { host, port: imapPort, secure: false },
        smtp: { host, port: smtpPort, secure: false },
        username: mailbox.email,
      },
    });
  };

  const stored = (core: Core, account: MailAccount) => core.vault.get(account.id);

  const current = (core: Core, account: MailAccount) =>
    core.services.accounts.require(LOCAL_USER_ID, account.id);

  beforeEach(async () => {
    const time = new ManualTime();
    mailbox = createGoogleMailbox(testInfra.greenmail);
    identity.email = mailbox.email;
    identity.subject = 'google-sub-1';
    issuing.revoked = false;
    stub = await startGoogleSignInStub({
      get email() {
        return identity.email;
      },
      get subject() {
        return identity.subject;
      },
      issueAccessToken: () =>
        issuing.revoked ? Promise.resolve('ya29-revoked') : mailbox.issueAccessToken(),
      clientId: GOOGLE_TEST_CLIENT_ID,
      now: () => time.now(),
    });
    const config: GoogleClientConfig = {
      clientId: GOOGLE_TEST_CLIENT_ID,
      clientSecret: null,
      tokenEndpoint: stub.tokenUrl,
      authEndpoint: stub.authUrl,
    };
    harness = startLocalCore({
      clock: time,
      googleClient: { load: () => Promise.resolve(config) },
      googleAuthorizer: new RedirectGoogleAuthorizer(config, GOOGLE_TEST_REDIRECT_URI),
      tokenTransport: fetchTokenTransport(),
      requireVerifiedGoogleIdentity: true,
      googleReconnect: true,
    });
  });

  afterEach(async () => {
    await harness.close();
    await stub.close();
    await mailbox.remove();
  });

  it('signs in again for an existing Gmail account', async () => {
    const { core } = harness;
    const account = await signedInAccount(core);
    await deliverMail(mailbox.account, {
      from: 'Peter <peter@example.com>',
      subject: 'Zmluva',
      text: 'Posielam zmluvu.',
    });
    await core.sync.syncNow(account.id);
    const query = ThreadListQuerySchema.parse({ view: 'inbox' });
    const threads = (await core.services.inbox.list(LOCAL_USER_ID, query)).items;
    expect(threads.map((thread) => thread.subject)).toEqual(['Zmluva']);
    const [thread] = threads;
    assert(thread !== undefined, 'the synced thread is missing');
    const task = await core.services.tasks.createManual(LOCAL_USER_ID, { threadId: thread.id });
    const first = await stored(core, account);

    const again = await authorize(core, account.id);

    expect(again.id).toBe(account.id);
    const renewed = await stored(core, account);
    const refreshTokens = stub.secrets.filter((secret) => secret.startsWith('refresh-'));
    expect(refreshTokens).toHaveLength(2);
    expect(renewed).toMatchObject({
      kind: 'oauth',
      refreshToken: refreshTokens[1],
      accessToken: mailbox.account.password,
      subject: 'google-sub-1',
    });
    expect(renewed).not.toEqual(first);
    expect(await core.services.accounts.list(LOCAL_USER_ID)).toHaveLength(1);
    expect((await core.services.inbox.list(LOCAL_USER_ID, query)).items).toMatchObject([
      { id: thread.id },
    ]);
    const tasks = await core.services.tasks.list(
      LOCAL_USER_ID,
      TaskListQuerySchema.parse({ threadId: thread.id }),
    );
    expect(tasks.items.map((item) => item.id)).toEqual([task.id]);
    await core.sync.syncNow(account.id);
    expect(await current(core, account)).toMatchObject({ status: 'connected', lastError: null });
  });

  it('refuses a revoked candidate while the stored token still works', async () => {
    const { core } = harness;
    const account = await signedInAccount(core);
    const before = await stored(core, account);
    issuing.revoked = true;

    const refused = authorize(core, account.id);
    await expect(refused).rejects.toMatchObject({ code: 'provider_error' });
    await expect(refused).rejects.toThrow(`Could not connect to ${mailbox.email}: `);

    expect(await stored(core, account)).toEqual(before);
    await core.sync.syncNow(account.id);
    expect(await current(core, account)).toMatchObject({ status: 'connected', lastError: null });
  });

  it('accepts a valid candidate while the stored token is revoked', async () => {
    const { core } = harness;
    const account = await signedInAccount(core);
    await mailbox.issueAccessToken();
    await expect(core.sync.syncNow(account.id)).rejects.toMatchObject({
      code: 'provider_error',
    });
    expect((await current(core, account)).status).toBe('error');

    await authorize(core, account.id);

    expect(await stored(core, account)).toMatchObject({
      accessToken: mailbox.account.password,
    });
    await core.sync.syncNow(account.id);
    expect(await current(core, account)).toMatchObject({ status: 'connected', lastError: null });
  });

  it('refuses a different Google subject for the re-sign-in', async () => {
    const { core } = harness;
    const account = await signedInAccount(core);
    const before = await stored(core, account);
    identity.subject = 'google-sub-2';

    await expect(authorize(core, account.id)).rejects.toMatchObject({
      code: 'validation_failed',
      message: GOOGLE_ACCOUNT_MISMATCH,
    });

    expect(await stored(core, account)).toEqual(before);
  });

  it('refuses another Google address for the re-sign-in', async () => {
    const { core } = harness;
    const account = await signedInAccount(core);
    const before = await stored(core, account);
    identity.email = 'iny@gmail.com';

    await expect(authorize(core, account.id)).rejects.toMatchObject({
      code: 'validation_failed',
      message: GOOGLE_ACCOUNT_MISMATCH,
    });

    expect(await stored(core, account)).toEqual(before);
  });

  it('binds a legacy account by its verified email', async () => {
    const { core } = harness;
    const account = await signedInAccount(core);
    const signedIn = await stored(core, account);
    assert(signedIn?.kind === 'oauth', 'the signed in account has no OAuth credentials');
    const { subject: _subject, ...legacy } = signedIn;
    await core.vault.set(account.id, legacy);
    identity.email = 'iny@gmail.com';

    await expect(authorize(core, account.id)).rejects.toMatchObject({
      code: 'validation_failed',
      message: GOOGLE_ACCOUNT_MISMATCH,
    });
    expect(await stored(core, account)).toEqual(legacy);

    identity.email = mailbox.email.toUpperCase();
    await authorize(core, account.id);

    expect(await stored(core, account)).toMatchObject({
      accessToken: mailbox.account.password,
      subject: 'google-sub-1',
    });
  });
});
