import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { queryKeys } from '@relay/client/react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { openAddAccount, typeInto } from '../../../test/support/account-form-driver';
import { renderApp } from '../../../test/support/render-app';

interface FlakyAccounts {
  readonly client: MailClient;
  setFailing(failing: boolean): void;
}

const flakyAccounts = (): FlakyAccounts => {
  const demo = createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } });
  const state = { failing: false };
  return {
    client: {
      ...demo,
      listAccounts: () =>
        state.failing ? Promise.reject(new Error('Jadro aplikácie nebeží.')) : demo.listAccounts(),
    },
    setFailing: (failing) => {
      state.failing = failing;
    },
  };
};

describe('RootNavigator', () => {
  it('keeps the navigation state when a background accounts refetch fails', async () => {
    const accounts = flakyAccounts();
    const queryClient = await renderApp(accounts.client);
    await openAddAccount();
    await typeInto('E-mail', 'jana@firma.sk');

    accounts.setFailing(true);
    await act(() => queryClient.refetchQueries({ queryKey: queryKeys.accounts() }));

    await waitFor(() => {
      expect(queryClient.getQueryState(queryKeys.accounts())?.status).toBe('error');
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByText('Účty sa nepodarilo načítať')).toBeNull();
    expect(screen.getByLabelText('E-mail')).toHaveDisplayValue('jana@firma.sk');
  });

  it('shows the accounts error on the first load and retries', async () => {
    const accounts = flakyAccounts();
    accounts.setFailing(true);
    await renderApp(accounts.client);

    expect(await screen.findByText('Účty sa nepodarilo načítať')).toBeTruthy();

    accounts.setFailing(false);
    await fireEvent.press(screen.getByLabelText('Skúsiť znova'));

    expect(await screen.findByLabelText('Pridať IMAP účet')).toBeTruthy();
  });
});
