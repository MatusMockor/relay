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
import { demoClientWith } from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp, testServices } from '../../../../test/support/render-app';
import { rootNavigation } from '../../../navigation/root-navigation';
import { RemovalLog } from '../removal-log';

const NEW_EMAIL = 'jana@firma.sk';
const NEW_ACCOUNT_PILL = 'Účet: Firma';
const ALL_ACCOUNTS_PILL = 'Účet: Všetky účty';

const addImapAccount = async (): Promise<void> => {
  await openAddAccount();
  await fillAccount(NEW_EMAIL, 'tajne-heslo');
  await submitAccount();
};

const openAddSheet = async (): Promise<void> => {
  await findRowFor('Obed v piatok?');
  await fireEvent.press(screen.getByRole('button', { name: ALL_ACCOUNTS_PILL }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Pridať účet' }));
};

const removeOnArrival = (client: MailClient, removals: RemovalLog): void => {
  client.subscribe((event) => {
    if (event.type !== 'account.upserted' || event.data.account.email !== NEW_EMAIL) {
      return;
    }
    removals.remove(event.data.account.id);
  });
};

describe('scope after adding an account', () => {
  it('switches the inbox to an account added from the account picker', async () => {
    await renderApp(demoClientWith());
    await openAddSheet();

    await addImapAccount();

    expect(await screen.findByRole('button', { name: NEW_ACCOUNT_PILL })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Obed v piatok\?/ })).toBeNull();
    });
  });

  it('shows an account added on Účty when going back to the inbox', async () => {
    await renderApp(demoClientWith());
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
  });

  it('keeps Všetky účty for the first account added on Welcome', async () => {
    await renderApp(
      createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } }),
    );

    await addImapAccount();

    expect(await screen.findByRole('button', { name: ALL_ACCOUNTS_PILL })).toBeTruthy();
    expect(screen.queryByRole('button', { name: NEW_ACCOUNT_PILL })).toBeNull();
    expect(stackRouteNames()).toEqual(['Main']);
  });

  it('does not switch to an account removed before the add finished', async () => {
    const client = demoClientWith();
    const removals = new RemovalLog();
    removeOnArrival(client, removals);
    await renderApp(client, testServices(client, { removals }));
    await openAddSheet();

    await addImapAccount();

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    });
    expect((await client.listAccounts()).map(({ email }) => email)).toContain(NEW_EMAIL);
    expect(screen.getByRole('button', { name: ALL_ACCOUNTS_PILL })).toBeTruthy();
    expect(screen.queryByRole('button', { name: NEW_ACCOUNT_PILL })).toBeNull();
  });
});
