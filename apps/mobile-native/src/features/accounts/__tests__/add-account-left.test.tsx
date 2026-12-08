import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { act, screen } from '@testing-library/react-native';
import {
  fillAccount,
  openAddAccount,
  submitAccount,
} from '../../../../test/support/account-form-driver';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { renderApp } from '../../../../test/support/render-app';
import { rootNavigation } from '../../../navigation/root-navigation';

const slowAccountClient = () => {
  const demo = createDemoMailClient({
    state: { ...buildDemoState(new Date()), accounts: [] },
  });
  const pending = { finish: (): void => undefined };
  const client: MailClient = {
    ...demo,
    createAccount: async (input) => {
      await new Promise<void>((resolve) => {
        pending.finish = resolve;
      });
      return demo.createAccount(input);
    },
  };
  return { client, pending };
};

describe('add account after the user left', () => {
  it('opens the inbox from Welcome when the account is created after leaving the form', async () => {
    const { client, pending } = slowAccountClient();
    await renderApp(client);
    await openAddAccount();
    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await submitAccount();

    await act(() => {
      rootNavigation.goBack();
    });
    expect(currentRouteName()).toBe('Welcome');
    await act(async () => {
      pending.finish();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(await screen.findByText('Doručená pošta')).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
  });
});
