import { existsSync, readFileSync } from 'node:fs';
import type { MailClient } from '@relay/client';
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
import { routeCommonJsSocketsToShims } from '@relay/react-native-node/testing';
import { GOOGLE_SIGN_IN_CANCELLED, type MobileGoogleConfig } from '@relay/shared/domain';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { type Cleanups, tempDatabaseFile } from '../../../../test/support/accounts-world';
import { accountRowLabels, openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { currentRouteName } from '../../../../test/support/composer-driver';
import { FollowingAuthSheet, startGoogleCore } from '../../../../test/support/google-sign-in-world';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { releaseRenderedApps, renderApp, testServices } from '../../../../test/support/render-app';
import { coreGoogleSignIn } from '../../../session/core-google-sign-in';

const GOOGLE = 'Prihlásiť sa cez Google';
const SUBJECT = 'Vitaj v Gmaile';
const LATER_SUBJECT = 'Po reštarte';
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const ACCESS_TOKEN_SECONDS = 3600;

jest.setTimeout(60_000);

describe('Google sign-in against GreenMail', () => {
  const cleanups: Cleanups = [];
  let mailbox: GoogleMailbox;
  let stub: GoogleSignInStub;
  let config: MobileGoogleConfig;
  let sheet: FollowingAuthSheet;
  let secrets: MemorySecretStore;
  let time: ManualTime;
  let file: string;
  let logs: string[];

  beforeEach(async () => {
    mailbox = createGoogleMailbox(testInfra.greenmail);
    time = new ManualTime();
    stub = await startGoogleSignInStub({
      email: mailbox.email,
      subject: 'google-sub-7',
      issueAccessToken: () => mailbox.issueAccessToken(),
      clientId: GOOGLE_TEST_CLIENT_ID,
      now: () => time.now(),
    });
    config = googleTestConfig(stub);
    sheet = new FollowingAuthSheet();
    secrets = new MemorySecretStore();
    logs = [];
    cleanups.push(
      () => stub.close(),
      () => mailbox.remove(),
    );
    file = tempDatabaseFile(cleanups);
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (
    configured = true,
  ): Promise<{ client: MailClient; stop: () => Promise<void> }> => {
    const restoreSockets = routeCommonJsSocketsToShims();
    const connection = startGoogleCore({ file, secrets, time, sheet, config, configured, logs });
    let stopped = false;
    const stop = async (): Promise<void> => {
      if (stopped) {
        return;
      }
      stopped = true;
      await releaseRenderedApps();
      await connection.shutdown();
      restoreSockets();
    };
    cleanups.push(stop);
    await connection.ready;
    const client = createLocalMailClient(connection.bridge);
    const google = coreGoogleSignIn(connection.bridge);
    await renderApp(client, testServices(client, { google }));
    return { client, stop };
  };

  const deliver = (subject: string): Promise<void> =>
    deliverMail(mailbox.account, { from: mailbox.email, subject, text: 'Ahoj' });

  const syncAll = async (client: MailClient): Promise<void> => {
    const accounts = await client.listAccounts();
    await Promise.all(accounts.map((account) => client.syncNow(account.id)));
  };

  const pressGoogle = async (): Promise<void> => {
    await fireEvent.press(await screen.findByRole('button', { name: GOOGLE }));
  };

  const waitUntilIdle = () =>
    waitFor(() => {
      expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
    }, SYNC_TIMEOUT);

  const storedTexts = (): string[] =>
    [file, `${file}-wal`, `${file}-shm`]
      .filter((path) => existsSync(path))
      .map((path) => readFileSync(path).toString('latin1'));

  it('signs in with Google and shows the Gmail inbox', async () => {
    const { client } = await start();

    await pressGoogle();
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    await deliver(SUBJECT);
    await syncAll(client);

    expect(await findRowFor(SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    await openAccountsFromPicker();
    expect(accountRowLabels().join(' ')).toContain(mailbox.email);
    const [account] = await client.listAccounts();
    const stored = await secrets.get(`credentials/${account?.id ?? ''}`);
    expect(JSON.parse(stored ?? 'null')).toMatchObject({ kind: 'oauth', provider: 'gmail' });
    expect(stub.secrets.length).toBe(3);
    const texts = [...storedTexts(), ...logs];
    expect(stub.secrets.filter((secret) => texts.some((text) => text.includes(secret)))).toEqual(
      [],
    );
  });

  it('stays on Welcome without a message when the sheet is closed', async () => {
    const { client } = await start();
    sheet.closesSheet = true;

    await pressGoogle();
    await waitUntilIdle();

    expect(sheet.openings).toHaveLength(1);
    expect(currentRouteName()).toBe('Welcome');
    expect(screen.queryByText(GOOGLE_SIGN_IN_CANCELLED)).toBeNull();
    expect(
      screen.container.queryAll((element) => element.props.accessibilityLiveRegion === 'polite'),
    ).toEqual([]);
    expect(stub.grants).toEqual([]);
    expect(await client.listAccounts()).toEqual([]);
  });

  it('shows the problem for a denied consent', async () => {
    const { client } = await start();
    stub.behavior.auth = 'deny';

    await pressGoogle();

    expect(
      await screen.findByText('Prístup k pošte v Google účte nebol povolený.', {}, SYNC_TIMEOUT),
    ).toBeTruthy();
    expect(currentRouteName()).toBe('Welcome');
    expect(await client.listAccounts()).toEqual([]);
  });

  it('refuses a Gmail account that is already added', async () => {
    const { client } = await start();
    await pressGoogle();
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    await openAccountsFromPicker();

    await pressGoogle();

    expect(await screen.findByText('Tento účet už máš pridaný.', {}, SYNC_TIMEOUT)).toBeTruthy();
    expect(currentRouteName()).toBe('Accounts');
    expect(await client.listAccounts()).toHaveLength(1);
  });

  it('shows the not configured message without a client ID', async () => {
    await start(false);

    await pressGoogle();

    expect(
      await screen.findByText(
        'Prihlásenie cez Google v tejto verzii aplikácie nie je nastavené.',
        {},
        SYNC_TIMEOUT,
      ),
    ).toBeTruthy();
    expect(sheet.openings).toEqual([]);
    expect(stub.grants).toEqual([]);
  });

  it('keeps the account after a restart with an expired token', async () => {
    const first = await start();
    await pressGoogle();
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    await first.stop();

    await time.advance((ACCESS_TOKEN_SECONDS - 60) * 1000);
    const second = await start();
    await syncAll(second.client);
    await deliver(LATER_SUBJECT);
    await syncAll(second.client);

    expect(await findRowFor(LATER_SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    expect(currentRouteName()).toBe('Mail');
    expect(stub.grants).toEqual(['authorization_code', 'refresh_token']);
  });
});
