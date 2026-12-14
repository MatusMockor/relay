import type { MailClient } from '@relay/client';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  fillAccount,
  openAddAccount,
  submitAccount,
} from '../../../../test/support/account-form-driver';
import { accountBody } from '../../../../test/support/accounts-world';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import { rootNavigation } from '../../../navigation/root-navigation';

const PICKER = 'Účet: Všetky účty';
const ADD_ACCOUNT = 'Pridať účet';
const GOOGLE = 'Prihlásiť sa cez Google';
const GOOGLE_BUSY = 'Prihlasujem cez Google...';
const SIGN_IN_BUSY = 'Prebieha iné prihlásenie. Skús to o chvíľu.';
const TIMEOUT = { timeout: 20_000, interval: 100 };

jest.setTimeout(60_000);

describe('Google sign-in from the account picker', () => {
  const world = useGoogleAppWorld();

  const startWithImapAccount = async (): Promise<MailClient> => {
    const imap = await createGreenMailMailbox();
    world.cleanups.push(() => imap.remove());
    const { client } = await world.start({
      before: async (core) => {
        await core.createAccount(accountBody(imap, 'IMAP'));
      },
    });
    return client;
  };

  const openAddSheet = async (): Promise<void> => {
    await fireEvent.press(await screen.findByRole('button', { name: PICKER }, TIMEOUT));
    await fireEvent.press(await screen.findByRole('button', { name: ADD_ACCOUNT }));
    await screen.findByRole('header', { name: ADD_ACCOUNT });
  };

  const providersOf = async (client: MailClient): Promise<string[]> =>
    (await client.listAccounts()).map(({ provider }) => provider).sort();

  it('lands in the inbox after signing in with Google', async () => {
    const client = await startWithImapAccount();
    await openAddSheet();

    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    }, TIMEOUT);
    expect(currentRouteName()).toBe('Mail');
    expect(screen.queryByRole('header', { name: ADD_ACCOUNT })).toBeNull();
    expect(await providersOf(client)).toEqual(['gmail', 'imap']);
  });

  it('tells the IMAP form to wait while a dismissed sheet still signs in', async () => {
    const client = await startWithImapAccount();
    await openAddSheet();
    world.sheet.hold();
    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));
    expect(screen.getByRole('button', { name: GOOGLE_BUSY })).toBeDisabled();

    await act(() => {
      rootNavigation.goBack();
    });
    await openAddSheet();
    await openAddAccount();
    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await submitAccount();

    expect(await screen.findByText(SIGN_IN_BUSY)).toBeTruthy();
    expect(await providersOf(client)).toEqual(['imap']);

    world.sheet.release();

    await waitFor(async () => {
      expect(await providersOf(client)).toEqual(['gmail', 'imap']);
    }, TIMEOUT);
    await waitFor(() => {
      expect(screen.queryByText(SIGN_IN_BUSY)).toBeNull();
    }, TIMEOUT);
    expect(stackRouteNames()).toEqual(['Main', 'AddAccount']);
  });
});
