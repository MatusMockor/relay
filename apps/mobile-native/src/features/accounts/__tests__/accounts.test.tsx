import { demoIds } from '@relay/client/demo';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { z } from 'zod';
import {
  ACCOUNTS_TITLE,
  accountRowLabels,
  MANAGE_ACCOUNTS,
  openAccountsFromPicker,
  removeButtonFor,
} from '../../../../test/support/accounts-driver';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { renderApp } from '../../../../test/support/render-app';

const MIN_TARGET = 44;
const TargetSchema = z.object({ minHeight: z.number(), minWidth: z.number() });

const onlyFirstAccount = () =>
  demoClientWith((state) => {
    state.accounts = state.accounts.slice(0, 1);
  });

describe('Účty screen', () => {
  it('lists accounts with the primary mark', async () => {
    await renderApp(demoClientWith());

    await openAccountsFromPicker();

    expect(accountRowLabels()).toEqual([
      'eFabrica, meno@efabrica.sk, Hlavný',
      'Osobný, meno@gmail.com',
      'Freelance, meno@studio.sk',
    ]);
    expect(screen.getAllByText('Hlavný')).toHaveLength(1);
    ['meno@efabrica.sk', 'meno@gmail.com', 'meno@studio.sk'].forEach((email) => {
      const button = removeButtonFor(email);
      const style = TargetSchema.parse(StyleSheet.flatten(button.props.style));
      expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TARGET);
      expect(style.minWidth).toBeGreaterThanOrEqual(MIN_TARGET);
    });
    expect(screen.getByRole('button', { name: 'Prihlásiť sa cez Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pridať IMAP účet' })).toBeTruthy();
  });

  it('opens Účty from the account picker', async () => {
    await renderApp(demoClientWith());
    await fireEvent.press(await screen.findByRole('button', { name: 'Účet: Všetky účty' }));

    await fireEvent.press(await screen.findByRole('button', { name: MANAGE_ACCOUNTS }));

    expect(await screen.findByRole('header', { name: ACCOUNTS_TITLE })).toBeTruthy();
    expect(currentRouteName()).toBe('Accounts');
    expect(stackRouteNames()).toEqual(['Main', 'Accounts']);
  });

  it('shows the account control with one account', async () => {
    await renderApp(onlyFirstAccount());
    await screen.findAllByTestId('thread-row');

    await openAccountsFromPicker();

    expect(accountRowLabels()).toEqual(['eFabrica, meno@efabrica.sk, Hlavný']);
  });

  it('opens the password fix for an account that cannot log in', async () => {
    const client = demoClientWith((state) => {
      state.accounts = state.accounts.map((account) =>
        account.id === demoIds.account('fl')
          ? { ...account, status: 'error', lastError: `No credentials stored for account x` }
          : account,
      );
    });
    await renderApp(client);
    await openAccountsFromPicker();
    const label = 'Freelance, meno@studio.sk, Účet sa nevie prihlásiť';
    expect(accountRowLabels()).toContain(label);

    await fireEvent.press(screen.getByRole('button', { name: label }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('FixPassword');
    });
  });

  it('offers Google sign-in instead of a password fix for a Gmail account', async () => {
    const client = demoClientWith((state) => {
      state.accounts = state.accounts.map((account) =>
        account.id === demoIds.account('os')
          ? { ...account, status: 'error', lastError: `No credentials stored for account x` }
          : account,
      );
    });
    await renderApp(client);
    await openAccountsFromPicker();
    const label = 'Osobný, meno@gmail.com, Účet sa nevie prihlásiť';

    expect(accountRowLabels()).toContain(label);
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
    expect(screen.getByHintText('Otvorí prihlásenie cez Google')).toBeTruthy();
    expect(screen.queryByHintText('Otvorí opravu hesla')).toBeNull();
  });

  it('opens the form for another account from Účty', async () => {
    await renderApp(demoClientWith());
    await openAccountsFromPicker();

    await fireEvent.press(screen.getByRole('button', { name: 'Pridať IMAP účet' }));

    expect(await screen.findByLabelText('E-mail')).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main', 'Accounts', 'AddAccount']);
  });
});
