import type { MailClient } from '@relay/client';
import { deliverMail } from '@relay/local-runtime/testing';
import { GOOGLE_SIGN_IN_CANCELLED } from '@relay/shared/domain';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { accountRowLabels, openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { currentRouteName } from '../../../../test/support/composer-driver';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { findRowFor } from '../../../../test/support/inbox-driver';

const GOOGLE = 'Prihlásiť sa cez Google';
const SUBJECT = 'Vitaj v Gmaile';
const LATER_SUBJECT = 'Po reštarte';
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const ACCESS_TOKEN_SECONDS = 3600;

jest.setTimeout(60_000);

describe('Google sign-in against GreenMail', () => {
  const world = useGoogleAppWorld();
  const start = (configured = true) => world.start({ configured });

  const deliver = (subject: string): Promise<void> =>
    deliverMail(world.mailbox.account, { from: world.mailbox.email, subject, text: 'Ahoj' });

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

  it('signs in with Google and shows the Gmail inbox', async () => {
    const { client } = await start();

    await pressGoogle();
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    await deliver(SUBJECT);
    await syncAll(client);

    expect(await findRowFor(SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    await openAccountsFromPicker();
    expect(accountRowLabels().join(' ')).toContain(world.mailbox.email);
    const [account] = await client.listAccounts();
    const stored = await world.secrets.get(`credentials/${account?.id ?? ''}`);
    expect(JSON.parse(stored ?? 'null')).toMatchObject({ kind: 'oauth', provider: 'gmail' });
    expect(world.stub.secrets.length).toBe(3);
    const texts = [...world.storedTexts(), ...world.logs];
    expect(
      world.stub.secrets.filter((secret) => texts.some((text) => text.includes(secret))),
    ).toEqual([]);
  });

  it('stays on Welcome without a message when the sheet is closed', async () => {
    const { client } = await start();
    world.sheet.closesSheet = true;

    await pressGoogle();
    await waitUntilIdle();

    expect(world.sheet.openings).toHaveLength(1);
    expect(currentRouteName()).toBe('Welcome');
    expect(screen.queryByText(GOOGLE_SIGN_IN_CANCELLED)).toBeNull();
    expect(
      screen.container.queryAll((element) => element.props.accessibilityLiveRegion === 'polite'),
    ).toEqual([]);
    expect(world.stub.grants).toEqual([]);
    expect(await client.listAccounts()).toEqual([]);
  });

  it('shows the problem for a denied consent', async () => {
    const { client } = await start();
    world.stub.behavior.auth = 'deny';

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
    expect(world.sheet.openings).toEqual([]);
    expect(world.stub.grants).toEqual([]);
  });

  it('keeps the account after a restart with an expired token', async () => {
    const first = await start();
    await pressGoogle();
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    await first.stop();

    await world.time.advance((ACCESS_TOKEN_SECONDS - 60) * 1000);
    const second = await start();
    await syncAll(second.client);
    await deliver(LATER_SUBJECT);
    await syncAll(second.client);

    expect(await findRowFor(LATER_SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    expect(currentRouteName()).toBe('Mail');
    expect(world.stub.grants).toEqual(['authorization_code', 'refresh_token']);
  });
});
