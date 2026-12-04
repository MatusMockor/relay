import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { screen } from '@testing-library/react-native';
import { renderApp } from '../../../test/support/render-app';

describe('App', () => {
  it('welcomes a user without accounts', async () => {
    await renderApp(
      createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } }),
    );

    expect(await screen.findByText('Relay')).toBeTruthy();
    expect(screen.getByLabelText('Pridať IMAP účet')).toBeTruthy();
  });

  it('opens the inbox when an account exists', async () => {
    await renderApp(createDemoMailClient());

    expect(await screen.findByText('Doručená pošta')).toBeTruthy();
    expect(screen.queryByLabelText('Pridať IMAP účet')).toBeNull();
  });
});
