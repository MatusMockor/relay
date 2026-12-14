import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  fillAccount,
  openAddAccount,
  submitAccount,
} from '../../../../test/support/account-form-driver';
import { openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { rootNavigation } from '../../../navigation/root-navigation';

const NEW_EMAIL = 'jana@firma.sk';
const NEW_ACCOUNT_PILL = 'Účet: Firma';
const ALL_ACCOUNTS_PILL = 'Účet: Všetky účty';
const FIRST_SYNC = 'Načítavam tvoju poštu';

const clientAddingUnsyncedAccounts = (accounts = buildDemoState(new Date()).accounts) => {
  const state = { ...buildDemoState(new Date()), accounts };
  const demo = createDemoMailClient({ state });
  const client: MailClient = {
    ...demo,
    createAccount: async (body) => {
      const account = { ...(await demo.createAccount(body)), lastSyncedAt: null };
      state.accounts = state.accounts.map((stored) =>
        stored.id === account.id ? account : stored,
      );
      return account;
    },
  };
  return client;
};

const addImapAccount = async (): Promise<void> => {
  await openAddAccount();
  await fillAccount(NEW_EMAIL, 'tajne-heslo');
  await submitAccount();
};

describe('scope after adding an account', () => {
  it('switches the inbox to an account added from the account picker', async () => {
    await renderApp(clientAddingUnsyncedAccounts());
    await findRowFor('Obed v piatok?');
    await fireEvent.press(screen.getByRole('button', { name: ALL_ACCOUNTS_PILL }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Pridať účet' }));

    await addImapAccount();

    expect(await screen.findByRole('button', { name: NEW_ACCOUNT_PILL })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
    expect(await screen.findByText(FIRST_SYNC)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Obed v piatok\?/ })).toBeNull();
  });

  it('shows an account added on Účty when going back to the inbox', async () => {
    await renderApp(clientAddingUnsyncedAccounts());
    await findRowFor('Obed v piatok?');
    await openAccountsFromPicker();

    await addImapAccount();
    await waitFor(() => {
      expect(currentRouteName()).toBe('Accounts');
    });
    await act(() => {
      rootNavigation.goBack();
    });

    expect(await screen.findByRole('button', { name: NEW_ACCOUNT_PILL })).toBeTruthy();
    expect(await screen.findByText(FIRST_SYNC)).toBeTruthy();
  });

  it('keeps Všetky účty for the first account added on Welcome', async () => {
    await renderApp(clientAddingUnsyncedAccounts([]));

    await addImapAccount();

    expect(await screen.findByRole('button', { name: ALL_ACCOUNTS_PILL })).toBeTruthy();
    expect(screen.queryByRole('button', { name: NEW_ACCOUNT_PILL })).toBeNull();
    expect(stackRouteNames()).toEqual(['Main']);
  });
});
