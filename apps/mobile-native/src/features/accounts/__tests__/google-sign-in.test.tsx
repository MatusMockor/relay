import { MailClientError, type MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { queryKeys } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { openAddAccount, typeInto } from '../../../../test/support/account-form-driver';
import {
  ACCOUNTS_TITLE,
  accountRowLabels,
  openAccountsFromPicker,
} from '../../../../test/support/accounts-driver';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { demoGoogleSignIn, heldAccountClient } from '../../../../test/support/demo-google-sign-in';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { renderApp, testServices } from '../../../../test/support/render-app';
import { rootNavigation } from '../../../navigation/root-navigation';

const GOOGLE = 'Prihlásiť sa cez Google';
const GOOGLE_BUSY = 'Prihlasujem cez Google...';
const IMAP = 'Pridať IMAP účet';
const SUBMIT = 'Pokračovať';
const DUPLICATE = 'Tento účet už máš pridaný.';
const MISSING_PASSWORD = 'Doplň heslo k schránke.';

const clientWithoutAccounts = (): MailClient =>
  createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } });

const renderWithGoogle = async (client: MailClient) => {
  const google = demoGoogleSignIn(client);
  const queryClient = await renderApp(client, testServices(client, { google }));
  return { google, queryClient };
};

const pressGoogle = async (): Promise<void> => {
  await fireEvent.press(await screen.findByRole('button', { name: GOOGLE }));
};

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

describe('Google sign-in', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('offers Google and IMAP on Welcome', async () => {
    await renderWithGoogle(clientWithoutAccounts());

    expect(await screen.findByRole('button', { name: GOOGLE })).toBeTruthy();
    expect(screen.getByRole('button', { name: IMAP })).toBeTruthy();
    expect(
      screen.getByText(
        'Prihlás sa cez Google alebo pripoj inú schránku cez IMAP. Nastavenia servera doplníme podľa adresy.',
      ),
    ).toBeTruthy();
  });

  it('opens the tabs after signing in from Welcome', async () => {
    const client = clientWithoutAccounts();
    const { google } = await renderWithGoogle(client);

    await pressGoogle();

    expect(await screen.findByText('Doručená pošta')).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
    expect(google.requests).toEqual([{}]);
    expect((await client.listAccounts()).map(({ provider }) => provider)).toEqual(['gmail']);
  });

  it('returns to Účty after signing in from Účty', async () => {
    await renderWithGoogle(demoClientWith());
    await openAccountsFromPicker();

    await pressGoogle();

    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(4);
    });
    expect(screen.getByRole('header', { name: ACCOUNTS_TITLE })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main', 'Accounts']);
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
  });

  it('starts one sign-in on a double tap', async () => {
    const held = heldAccountClient();
    const { google } = await renderWithGoogle(held.client);
    const button = await screen.findByRole('button', { name: GOOGLE });

    await act(async () => {
      await fireEvent.press(button);
      await fireEvent.press(button);
    });
    held.finish();

    expect(await screen.findByText('Doručená pošta')).toBeTruthy();
    expect(google.requests).toHaveLength(1);
    expect(await held.client.listAccounts()).toHaveLength(1);
  });

  it('keeps the IMAP choice disabled while the sign-in runs', async () => {
    const held = heldAccountClient();
    const { google } = await renderWithGoogle(held.client);

    await pressGoogle();

    const busy = screen.getByRole('button', { name: GOOGLE_BUSY });
    expect(busy).toBeDisabled();
    expect(screen.queryByRole('button', { name: GOOGLE })).toBeNull();
    expect(screen.getByRole('button', { name: IMAP })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: IMAP }));
    expect(currentRouteName()).toBe('Welcome');

    held.fail(new MailClientError({ code: 'conflict', message: 'Account already exists' }));

    expect(await screen.findByText(DUPLICATE)).toBeTruthy();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: IMAP })).not.toBeDisabled();
    expect(google.requests).toHaveLength(1);
  });

  it('keeps the IMAP form from submitting while the sign-in runs', async () => {
    const held = heldAccountClient();
    await renderWithGoogle(held.client);
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');

    await pressGoogle();

    expect(screen.getByRole('button', { name: GOOGLE_BUSY })).toBeDisabled();
    expect(screen.getByRole('button', { name: SUBMIT })).toBeDisabled();
    await fireEvent(screen.getByLabelText('Meno odosielateľa'), 'submitEditing');
    expect(screen.queryByText(MISSING_PASSWORD)).toBeNull();

    held.fail(new MailClientError({ code: 'conflict', message: 'Account already exists' }));

    expect(await screen.findByText(DUPLICATE)).toBeTruthy();
    expect(screen.getByRole('button', { name: SUBMIT })).not.toBeDisabled();
    await fireEvent(screen.getByLabelText('Meno odosielateľa'), 'submitEditing');
    expect(await screen.findByText(MISSING_PASSWORD)).toBeTruthy();
  });

  it('offers Google sign-in for a Gmail address in the IMAP form', async () => {
    const { google } = await renderWithGoogle(clientWithoutAccounts());
    await openAddAccount();

    await typeInto('E-mail', 'jana@googlemail.com');
    expect(screen.getByRole('button', { name: GOOGLE })).toBeTruthy();
    await typeInto('E-mail', ' jana@gmail.com ');
    expect(screen.getByText('Pri IMAP použi heslo aplikácie.')).toBeTruthy();
    await pressGoogle();

    expect(await screen.findByText('Doručená pošta')).toBeTruthy();
    expect(google.requests).toEqual([{ loginHint: 'jana@gmail.com' }]);
  });

  it('offers no Google sign-in for an Outlook address', async () => {
    await renderWithGoogle(clientWithoutAccounts());
    await openAddAccount();

    for (const email of ['jana@outlook.com', 'jana@hotmail.com']) {
      await typeInto('E-mail', email);
      expect(screen.queryByRole('button', { name: GOOGLE })).toBeNull();
    }
  });

  it('keeps the account but does not navigate after leaving the form', async () => {
    const held = heldAccountClient();
    const { queryClient } = await renderWithGoogle(held.client);
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');
    await pressGoogle();

    await act(() => {
      rootNavigation.goBack();
    });
    held.finish();
    await settle();

    expect(currentRouteName()).toBe('Welcome');
    await waitFor(() => {
      const accounts = queryClient.getQueryData<readonly MailAccount[]>(queryKeys.accounts());
      expect(accounts?.map(({ provider }) => provider)).toEqual(['gmail']);
    });
    expect(screen.queryByText('Doručená pošta')).toBeNull();
  });

  it('drops a late problem after leaving the screen', async () => {
    const held = heldAccountClient(demoClientWith());
    await renderWithGoogle(held.client);
    await openAccountsFromPicker();
    await pressGoogle();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await act(() => {
      rootNavigation.goBack();
    });
    held.fail(new MailClientError({ code: 'conflict', message: 'Account already exists' }));
    await settle();
    await openAccountsFromPicker();

    expect(announce).not.toHaveBeenCalledWith(DUPLICATE);
    expect(screen.queryByText(DUPLICATE)).toBeNull();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
  });

  it('shows the problem of a failed sign-in', async () => {
    const held = heldAccountClient();
    await renderWithGoogle(held.client);
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await pressGoogle();

    held.fail(new MailClientError({ code: 'conflict', message: 'Account already exists' }));

    const problem = await screen.findByText(DUPLICATE);
    expect(problem.props.accessibilityLiveRegion).toBe('polite');
    expect(announce).toHaveBeenCalledWith(DUPLICATE);
    expect(currentRouteName()).toBe('Welcome');
  });
});
