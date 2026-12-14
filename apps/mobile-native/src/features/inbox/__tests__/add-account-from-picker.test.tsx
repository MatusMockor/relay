import type { MailClient } from '@relay/client';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import {
  fillAccount,
  openAddAccount,
  submitAccount,
} from '../../../../test/support/account-form-driver';
import { MANAGE_ACCOUNTS } from '../../../../test/support/accounts-driver';
import {
  currentRouteName,
  stackRouteNames,
  stackRoutes,
} from '../../../../test/support/composer-driver';
import { ConsentingGoogleSignIn } from '../../../../test/support/consenting-google-sign-in';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp, testServices } from '../../../../test/support/render-app';
import { rootNavigation } from '../../../navigation/root-navigation';
import { ADD_ACCOUNT } from '../AccountActions';

const PICKER = 'Účet: Všetky účty';
const GOOGLE = 'Prihlásiť sa cez Google';
const IMAP = 'Pridať IMAP účet';
const NEW_EMAIL = 'jana@firma.sk';

const openPicker = async (client: MailClient = demoClientWith()): Promise<void> => {
  await renderApp(client);
  await findRowFor('Obed v piatok?');
  await fireEvent.press(screen.getByRole('button', { name: PICKER }));
  await screen.findByRole('button', { name: ADD_ACCOUNT });
};

const openAddSheet = async (): Promise<void> => {
  await fireEvent.press(screen.getByRole('button', { name: ADD_ACCOUNT }));
  await screen.findByRole('header', { name: ADD_ACCOUNT });
};

const LabelSchema = z.object({ accessibilityLabel: z.string().optional() });

const accountActionNames = (): (string | undefined)[] =>
  screen
    .getAllByRole('button')
    .map((button) => LabelSchema.parse(button.props).accessibilityLabel)
    .filter((name) => name === ADD_ACCOUNT || name === MANAGE_ACCOUNTS);

describe('adding an account from the account picker', () => {
  it('offers Pridať účet right above Spravovať účty', async () => {
    await openPicker();

    expect(accountActionNames()).toEqual([ADD_ACCOUNT, MANAGE_ACCOUNTS]);
    expect(screen.getByHintText('Ponúkne prihlásenie cez Google alebo pridanie IMAP účtu')).toBe(
      screen.getByRole('button', { name: ADD_ACCOUNT }),
    );
    expect(screen.getByHintText('Otvorí zoznam účtov')).toBe(
      screen.getByRole('button', { name: MANAGE_ACCOUNTS }),
    );
  });

  it('replaces the picker with the add choices', async () => {
    await openPicker();

    await openAddSheet();

    expect(screen.getByRole('button', { name: GOOGLE })).toBeTruthy();
    expect(screen.getByRole('button', { name: IMAP })).toBeTruthy();
    expect(screen.queryByRole('button', { name: MANAGE_ACCOUNTS })).toBeNull();
    expect(stackRouteNames()).toEqual(['Main', 'AddAccountSheet']);
  });

  it('opens the IMAP form in place of the sheet and goes back to the inbox', async () => {
    await openPicker();
    await openAddSheet();

    await openAddAccount();

    expect(stackRouteNames()).toEqual(['Main', 'AddAccount']);
    expect(stackRoutes()[1]?.params).toEqual({ origin: 'inbox' });

    await act(() => {
      rootNavigation.goBack();
    });

    expect(stackRouteNames()).toEqual(['Main']);
    expect(currentRouteName()).toBe('Mail');
  });

  it('lands in the inbox after adding an IMAP account', async () => {
    const client = demoClientWith();
    await openPicker(client);
    await openAddSheet();
    await openAddAccount();

    await fillAccount(NEW_EMAIL, 'tajne-heslo');
    await submitAccount();

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    });
    expect(currentRouteName()).toBe('Mail');
    expect((await client.listAccounts()).map((account) => account.email)).toContain(NEW_EMAIL);
    await fireEvent.press(await screen.findByRole('button', { name: PICKER }));
    expect(await screen.findByRole('button', { name: 'Firma' })).toBeTruthy();
  });

  it('lands in the inbox after signing in with Google', async () => {
    const client = demoClientWith();
    const google = new ConsentingGoogleSignIn(client, 'jana@gmail.com');
    await renderApp(client, testServices(client, { google }));
    await findRowFor('Obed v piatok?');
    await fireEvent.press(screen.getByRole('button', { name: PICKER }));
    await fireEvent.press(await screen.findByRole('button', { name: ADD_ACCOUNT }));

    await fireEvent.press(await screen.findByRole('button', { name: GOOGLE }));

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    });
    expect(currentRouteName()).toBe('Mail');
    expect((await client.listAccounts()).map((account) => account.email)).toContain(
      'jana@gmail.com',
    );
    expect(screen.queryByRole('header', { name: ADD_ACCOUNT })).toBeNull();
    expect(screen.queryByRole('button', { name: GOOGLE })).toBeNull();
  });
});
